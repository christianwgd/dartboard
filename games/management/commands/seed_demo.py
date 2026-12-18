"""Fill an empty installation with demo players, a league and finished matches to try the app with."""
import os
import random
from datetime import timedelta

from django.contrib.auth import get_user_model
from django.core.management.base import BaseCommand, CommandError
from django.db import transaction
from django.utils import timezone

from games import legstats, x01
from games.models import Dart, Leg, Match, MatchPlayer, Turn
from player.models import League, Player

# username, first name, nickname, skill (0..1, roughly how often a dart lands where it was aimed)
DEMO_PLAYERS = [
    ('anna', 'Anna', 'Anni', 0.62),
    ('ben', 'Ben', None, 0.48),
    ('chris', 'Chris', 'Chrissi', 0.55),
    ('dana', 'Dana', None, 0.40),
    ('emil', 'Emil', 'Ems', 0.33),
    ('fiona', 'Fiona', None, 0.52),
]
LEAGUE_NAME = 'Friday Night'
LEAGUE_MEMBERS = ['anna', 'ben', 'chris', 'fiona']

# Neighbours on the board, used when a dart misses its segment.
BOARD = [20, 1, 18, 4, 13, 6, 10, 15, 2, 17, 3, 19, 7, 16, 8, 11, 14, 9, 12, 5]


def neighbour(rng, segment):
    i = BOARD.index(segment)
    return BOARD[(i + rng.choice((-1, 1))) % len(BOARD)]


def aim(remaining, darts_left):
    """Where a sensible player aims: (segment, multiplier)."""
    if remaining == 50:
        return (25, 2)
    if remaining <= 40 and remaining % 2 == 0:
        return (remaining // 2, 2)
    if remaining <= 40:
        return (1, 1)  # odd number: take one off to leave a double
    if remaining <= 60:
        return (remaining - 40 if remaining - 40 <= 20 else remaining - 32, 1)
    if remaining <= 100 and darts_left >= 2:
        return (19, 3) if (remaining - 57) % 2 == 0 and remaining - 57 <= 40 else (20, 3)
    return (20, 3)


def throw(rng, target, skill):
    segment, multiplier = target
    roll = rng.random()
    if segment == 25:
        if roll < skill * 0.5:
            return (25, multiplier)
        return (25, 1) if roll < skill else (rng.choice(BOARD), 1)
    if roll < skill:
        return target
    if multiplier > 1 and roll < skill + (1 - skill) * 0.6:
        return (segment, 1)
    if multiplier == 2 and roll < skill + (1 - skill) * 0.8:
        return (0, 0)  # outside the double ring
    return (neighbour(rng, segment), 1)


def play_turn(rng, start, config, skill):
    """Throw up to three darts from ``start``; returns (darts, TurnResult, darts aimed at a double)."""
    darts, at_double, remaining = [], 0, start
    for darts_left in (3, 2, 1):
        target = aim(remaining, darts_left)
        if target[1] == 2:
            at_double += 1
        darts.append(throw(rng, target, skill))
        result = x01.apply_turn(start, config, darts=darts)
        if result.is_bust or result.is_checkout:
            break
        remaining = result.remaining_after
    return darts, result, at_double


class Command(BaseCommand):
    help = 'Create demo players (password from --password or DARTBOARD_DEMO_PASSWORD), a league and finished matches.'

    def add_arguments(self, parser):
        parser.add_argument('--password', help='Password for every demo user.')
        parser.add_argument('--matches', type=int, default=24, help='Number of finished matches to create.')
        parser.add_argument('--seed', type=int, default=180, help='Random seed, so runs are reproducible.')

    @transaction.atomic
    def handle(self, *args, **options):
        password = options['password'] or os.environ.get('DARTBOARD_DEMO_PASSWORD')
        if not password:
            msg = 'Give --password or set DARTBOARD_DEMO_PASSWORD.'
            raise CommandError(msg)
        rng = random.Random(options['seed'])  # noqa: S311 - demo data, not security

        players, skills = {}, {}
        user_model = get_user_model()
        for username, first_name, nickname, skill in DEMO_PLAYERS:
            user, created = user_model.objects.get_or_create(
                username=username, defaults={'first_name': first_name},
            )
            if created:
                user.set_password(password)
                user.save()
            players[username], _ = Player.objects.get_or_create(user=user, defaults={'nickname': nickname})
            skills[players[username].pk] = skill

        league, _ = League.objects.get_or_create(name=LEAGUE_NAME)
        league.players.add(*(players[u] for u in LEAGUE_MEMBERS))
        league.managers.add(players['anna'])

        if Match.objects.filter(players__player__in=players.values()).exists():
            self.stdout.write('Demo matches already exist, only users and the league were checked.')
            return

        now = timezone.now()
        usernames = [p[0] for p in DEMO_PLAYERS]
        for i in range(options['matches']):
            in_league = i % 3 == 0
            pool = LEAGUE_MEMBERS if in_league else usernames
            count = 3 if i % 7 == 6 else 2
            seated = [players[u] for u in rng.sample(pool, count)]
            start = 301 if i % 5 == 4 else 501
            config = x01.X01Config(start=start, out_rule='double', legs_to_win=rng.choice((2, 3)))
            played_at = now - timedelta(days=60 * (options['matches'] - i) / options['matches'], hours=rng.random() * 3)
            self._play_match(rng, config, seated, skills, league if in_league else None, played_at)

        self.stdout.write(self.style.SUCCESS(
            f'Created {len(players)} demo players, the league "{LEAGUE_NAME}" and {options["matches"]} matches.',
        ))

    def _play_match(self, rng, config, seated, skills, league, played_at):  # noqa: PLR0913
        match = Match.objects.create(
            league=league, config={
                'start': config.start, 'in_rule': config.in_rule, 'out_rule': config.out_rule,
                'legs_to_win': config.legs_to_win, 'sets_to_win': None,
            },
            status=Match.Status.DONE, created_at=played_at,
        )
        seats = [MatchPlayer.objects.create(match=match, player=p, seat=s) for s, p in enumerate(seated)]
        legs_won = [0] * len(seats)
        clock = played_at
        leg_index = 0
        while max(legs_won) < config.legs_to_win:
            starter = x01.leg_starter(leg_index, len(seats))
            leg = Leg.objects.create(match=match, ord=leg_index + 1, starter_seat=starter, started_at=clock)
            remaining = [config.start] * len(seats)
            ord_, seat, darts_total = 0, starter, 0
            while True:
                ord_ += 1
                player = seats[seat].player
                darts, result, at_double = play_turn(rng, remaining[seat], config, skills[player.pk])
                total = sum(x01.dart_points(d) for d in darts)
                clock += timedelta(seconds=25)
                turn = Turn.objects.create(
                    leg=leg, seat=seat, player=player, ord=ord_, total=0 if result.is_bust else total,
                    remaining_after=result.remaining_after, is_bust=result.is_bust,
                    is_checkout=result.is_checkout, darts_used=len(darts), darts_at_double=at_double,
                    created_at=clock,
                )
                for idx, (segment, multiplier) in enumerate(darts, start=1):
                    Dart.objects.create(turn=turn, idx=idx, segment=segment, multiplier=multiplier)
                darts_total += len(darts)
                remaining[seat] = result.remaining_after
                if result.is_checkout:
                    legs_won[seat] += 1
                    leg.winner, leg.ended_at, leg.darts_total = player, clock, darts_total
                    leg.save()
                    legstats.write_leg(leg)
                    break
                seat = (seat + 1) % len(seats)
            leg_index += 1
        for mp, won in zip(seats, legs_won):
            mp.legs_won = won
            mp.save(update_fields=['legs_won'])
        winner = seats[legs_won.index(max(legs_won))].player
        match.winner, match.finished_at = winner, clock
        match.save(update_fields=['winner', 'finished_at'])
