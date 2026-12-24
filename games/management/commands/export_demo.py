"""Write the sample data of the public demo: real answers of the API for a freshly seeded database."""
import json
import random
import uuid
from datetime import timedelta
from itertools import permutations
from pathlib import Path

from django.conf import settings
from django.core.management import call_command
from django.core.management.base import BaseCommand, CommandError
from django.test import Client
from django.utils import timezone

from games import atc, cricket, services, training
from games.management.commands.seed_demo import DEMO_PLAYERS, throw
from games.models import LegStat, Match, TrainingSession, Turn
from player.models import Player

VISITOR = 'anna'  # who the visitor is signed in as
X01_MATCHES = 24
OTHER_MATCHES = 6  # of Cricket and of Around the Clock
TRAININGS = 10  # of each training game
MODES = ('x01', 'cricket', 'atc')
METRICS = {'x01': ('avg', 'first9', 'checkoutPct'), 'cricket': ('mpr',), 'atc': ('hitRate',)}
BASE = '/api/v1'


def cricket_target(match, seat):
    """The highest field the seat has not closed yet, or the 20 to score on."""
    marks = [0] * len(cricket.FIELDS)
    leg = match.legs.order_by('pk').last()
    for segment, multiplier in leg.turns.filter(seat=seat).values_list('darts__segment', 'darts__multiplier'):
        if segment in cricket.FIELDS:
            marks[cricket.FIELDS.index(segment)] += multiplier
    field = next((f for f, n in zip(cricket.FIELDS, marks) if n < cricket.CLOSED), 20)
    return (field, 2 if field == 25 else 3)


class Command(BaseCommand):
    help = 'Seed an empty database and write what the public demo shows to a JSON file.'

    def add_arguments(self, parser):
        parser.add_argument('output', type=Path)

    def handle(self, *args, **options):
        if Match.objects.exists() or Player.objects.filter(computer_average=None).exists():
            msg = 'This needs an empty database: it writes every player and match into a public file.'
            raise CommandError(msg)
        call_command('seed_demo', password=uuid.uuid4().hex, matches=X01_MATCHES, stdout=self.stdout)
        self._play_other_games()
        self._train()

        settings.ALLOWED_HOSTS = ['testserver']
        self.client = Client()
        self.client.force_login(Player.objects.get(user__username=VISITOR).user)
        answers = {path: self._get(path) for path in self._paths()}
        options['output'].write_text(json.dumps(
            {'at': timezone.now().isoformat(), 'answers': answers}, separators=(',', ':'),
        ))
        self.stdout.write(f'Wrote {len(answers)} answers to {options["output"]}.')

    def _get(self, path):
        response = self.client.get(BASE + path)
        if response.status_code != 200:
            msg = f'{path} answered {response.status_code}.'
            raise CommandError(msg)
        return response.json()

    def _paths(self):
        yield from ('/me', '/players', '/computers', '/leagues', '/matches?limit=100', '/achievements/latest?limit=20')
        for pk in Match.objects.values_list('pk', flat=True):
            yield from (f'/matches/{pk}', f'/matches/{pk}/achievements')
        people = list(Player.objects.filter(computer_average=None).order_by('pk').values_list('pk', flat=True))
        # Two computers without a match stand in for everyone who has not played yet.
        nobody = list(Player.objects.exclude(computer_average=None).order_by('pk').values_list('pk', flat=True)[:2])
        league = Match.objects.exclude(league=None).values_list('league_id', flat=True).first()
        for pk in people:
            yield f'/players/{pk}/profile'
        for pk in [*people, nobody[0]]:
            yield f'/achievements/players/{pk}'
            yield f'/training/players/{pk}'
            for query in ('', f'leagueId={league}'):
                stats = f'/stats/players/{pk}'
                yield f'{stats}?{query}'
                yield f'{stats}/cricket?{query}'
                yield f'{stats}/atc?{query}'
                for mode in ('x01', 'cricket'):
                    yield f'{stats}/hits?{query}&mode={mode}'
                for metrics in METRICS.values():
                    for metric in metrics:
                        yield f'{stats}/trend?{query}&metric={metric}&bucket=match'
        for a, b in [*permutations(people, 2), nobody]:
            for mode in MODES:
                yield f'/stats/head-to-head?a={a}&b={b}&mode={mode}'

    def _play_other_games(self):
        rng = random.Random(20)  # noqa: S311 - demo data, not security
        spreads = {username: spread for username, _, _, spread in DEMO_PLAYERS}
        players = {p.user.username: p for p in Player.objects.filter(user__username__in=spreads).select_related('user')}
        now = timezone.now()
        for i in range(OTHER_MATCHES * 2):
            others = rng.sample([u for u in spreads if u != VISITOR], 2 if i % 4 == 3 else 1)
            names = rng.sample([VISITOR, *others], len(others) + 1)
            config = (
                atc.AtcConfig('one', bull=True, legs_to_win=1) if i % 2
                else cricket.CricketConfig('standard', 2)
            )
            match = services.create_match(None, config, [players[n].pk for n in names])
            self._play(rng, match, config, [spreads[n] for n in names])
            self._move(match, now - timedelta(days=50 - i * 3.5, hours=rng.random() * 3))

    def _train(self):
        """The visitor gets better at Bob's 27 and at treble 20."""
        rng = random.Random(27)  # noqa: S311 - demo data, not security
        player = Player.objects.get(user__username=VISITOR)
        now = timezone.now()
        for i in range(TRAININGS):
            spread = 17 - i * 0.5
            for drill, targets in (
                (training.Drill(training.BOBS27), [(n, 2) for n in training.BOBS27_TARGETS for _ in range(3)]),
                (training.Drill(training.NUMBER, target=20, ring='treble'), [(20, 3)] * training.NUMBER_DARTS),
            ):
                darts = [throw(rng, target, spread) for target in targets]
                if drill.name == training.BOBS27:
                    darts = darts[:training.bobs27_length(darts)]
                result = training.judge(drill, darts)
                TrainingSession.objects.create(
                    player=player, drill=drill.name, variant=drill.variant, darts=darts, score=result.score,
                    hits=result.hits, finished_at=now - timedelta(days=4 * (TRAININGS - i), hours=rng.random() * 3),
                    created_by=player.user,
                )

    @staticmethod
    def _play(rng, match, config, spreads):
        while match.status == Match.Status.LIVE:
            leg = match.legs.order_by('pk').last()
            thrown = leg.turns.count()
            seat = (leg.starter_seat + thrown) % len(spreads)
            darts = []
            for _ in range(3):
                if isinstance(config, atc.AtcConfig):
                    before = leg.turns.filter(seat=seat).order_by('ord').last()
                    left = before.remaining_after if before else config.start
                    if darts:
                        left = atc.apply_turn(left, config, darts).left
                    if left == 0:
                        break
                    target = (atc.target(config, left), 1)
                else:
                    target = cricket_target(match, seat)
                darts.append(throw(rng, target, spreads[seat]))
            # Darts after the one that wins the leg are not accepted, so leave them away.
            for count in range(len(darts), 0, -1):
                turn = services.TurnInput(
                    id=uuid.uuid4(), leg_index=match.legs.count() - 1, seat=seat, darts=darts[:count], total=None,
                )
                try:
                    services.record_turn(match.pk, turn)
                    break
                except services.InvalidTurnError:
                    continue
            match.refresh_from_db()

    @staticmethod
    def _move(match, when):
        match.legs.filter(ended_at__isnull=False).update(ended_at=when)
        Turn.objects.filter(leg__match=match).update(created_at=when)
        LegStat.objects.filter(match=match).update(ended_at=when)
        Match.objects.filter(pk=match.pk).update(created_at=when, finished_at=when)
