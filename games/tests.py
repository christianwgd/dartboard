import json
import uuid
from pathlib import Path

import pytest
from django.contrib.auth import get_user_model
from django.db import IntegrityError, transaction
from django.db.models import ProtectedError
from django.test import TestCase

from games import x01
from games.models import Dart, Leg, Match, MatchPlayer, Turn
from player.models import Player

VECTORS_PATH = Path(__file__).resolve().parent.parent / 'shared' / 'x01-vectors.json'
VECTORS = json.loads(VECTORS_PATH.read_text(encoding='utf-8'))


def _config(case):
    return x01.X01Config.from_dict(case.get('config', {}))


@pytest.mark.parametrize('case', VECTORS['cases'], ids=lambda c: f"{c['kind']}: {c['name']}")
def test_shared_vector(case):
    inp, expected = case['input'], case['expected']
    kind = case['kind']
    if kind == 'turn':
        def run():
            return x01.apply_turn(
                inp['remaining'], _config(case), total=inp.get('total'),
                darts=[tuple(d) for d in inp['darts']] if 'darts' in inp else None,
            )
    elif kind == 'leg_starter':
        def run():
            return x01.leg_starter(inp['leg_index'], inp['num_players'], inp.get('first_starter', 0))
    elif kind == 'leg_winner':
        def run():
            return x01.leg_winner([tuple(t) for t in inp['turns']])
    elif kind == 'match_state':
        def run():
            return x01.match_state(_config(case), inp['num_players'], inp['leg_winners'])
    else:
        pytest.fail(f'unknown vector kind {kind}')

    if expected.get('error'):
        with pytest.raises(ValueError, match=r'.+'):
            run()
        return
    result = run()
    if kind == 'turn':
        assert result == (expected['remaining_after'], expected['is_bust'], expected['is_checkout'])
    elif kind in ('leg_starter', 'leg_winner'):
        assert result == expected['seat']
    else:
        assert (list(result.legs), list(result.sets), result.winner) == (
            expected['legs'], expected['sets'], expected['winner'],
        )


def test_vectors_cover_enough():
    assert len(VECTORS['cases']) >= 40
    assert {c['kind'] for c in VECTORS['cases']} == {'turn', 'leg_starter', 'leg_winner', 'match_state'}
    assert VECTORS['$comment']


@pytest.mark.parametrize('kwargs', [
    {'in_rule': 'triple'}, {'out_rule': 'none'}, {'start': 1}, {'legs_to_win': 0}, {'sets_to_win': 0},
])
def test_invalid_config(kwargs):
    with pytest.raises(ValueError, match=r'.+'):
        x01.X01Config(**kwargs)


def test_apply_turn_needs_exactly_one_input():
    config = x01.X01Config()
    with pytest.raises(ValueError, match=r'.+'):
        x01.apply_turn(100, config)
    with pytest.raises(ValueError, match=r'.+'):
        x01.apply_turn(100, config, total=10, darts=[(10, 1)])


class ModelTestBase(TestCase):
    @classmethod
    def setUpTestData(cls):
        user_model = get_user_model()
        cls.p1 = Player.objects.create(user=user_model.objects.create_user('anna'))
        cls.p2 = Player.objects.create(user=user_model.objects.create_user('ben'))
        cls.match = Match.objects.create(config={'start': 501})
        cls.leg = Leg.objects.create(match=cls.match, ord=1)

    def make_turn(self, ord_=1, **kwargs):
        defaults = {'leg': self.leg, 'seat': 0, 'ord': ord_, 'total': 60, 'remaining_after': 441}
        return Turn.objects.create(**{**defaults, **kwargs})

    def assert_integrity_error(self, func):
        with pytest.raises(IntegrityError), transaction.atomic():
            func()


class MatchModelTests(ModelTestBase):
    def test_defaults_and_str(self):
        assert self.match.status == Match.Status.LIVE
        assert self.match.mode == Match.Mode.X01
        assert self.match.league is None
        assert 'X01' in str(self.match)

    def test_seats_unique(self):
        MatchPlayer.objects.create(match=self.match, player=self.p1, seat=0)
        self.assert_integrity_error(lambda: MatchPlayer.objects.create(match=self.match, player=self.p2, seat=0))

    def test_player_once_per_match(self):
        MatchPlayer.objects.create(match=self.match, player=self.p1, seat=0)
        self.assert_integrity_error(lambda: MatchPlayer.objects.create(match=self.match, player=self.p1, seat=1))

    def test_seat_range(self):
        self.assert_integrity_error(lambda: MatchPlayer.objects.create(match=self.match, player=self.p1, seat=8))
        MatchPlayer.objects.create(match=self.match, player=self.p1, seat=7)

    def test_player_is_protected(self):
        MatchPlayer.objects.create(match=self.match, player=self.p1, seat=0)
        with pytest.raises(ProtectedError):
            self.p1.delete()

    def test_winner_set_null(self):
        match = Match.objects.create(winner=self.p2)
        self.p2.delete()
        match.refresh_from_db()
        assert match.winner is None


class LegModelTests(ModelTestBase):
    def test_unique_with_sets(self):
        Leg.objects.create(match=self.match, set_no=1, ord=1)
        self.assert_integrity_error(lambda: Leg.objects.create(match=self.match, set_no=1, ord=1))
        Leg.objects.create(match=self.match, set_no=2, ord=1)

    def test_unique_without_sets(self):
        # setUpTestData already created leg 1 without a set
        self.assert_integrity_error(lambda: Leg.objects.create(match=self.match, ord=1))
        Leg.objects.create(match=self.match, ord=2)


class TurnModelTests(ModelTestBase):
    def test_client_supplied_uuid_and_default(self):
        wanted = uuid.uuid4()
        assert self.make_turn(1, id=wanted).pk == wanted
        assert isinstance(self.make_turn(2).pk, uuid.UUID)

    def test_unique_ord_per_leg(self):
        self.make_turn(1)
        self.assert_integrity_error(lambda: self.make_turn(1))

    def test_total_range(self):
        self.make_turn(1, total=180)
        self.make_turn(2, total=0)
        self.assert_integrity_error(lambda: self.make_turn(3, total=181))

    def test_darts_used_range(self):
        self.assert_integrity_error(lambda: self.make_turn(1, darts_used=0))
        self.assert_integrity_error(lambda: self.make_turn(2, darts_used=4))
        self.make_turn(3, darts_used=1)

    def test_darts_at_double_may_be_unknown(self):
        assert self.make_turn(1).darts_at_double is None

    def test_player_set_null(self):
        turn = self.make_turn(1, player=self.p1)
        MatchPlayer.objects.filter(player=self.p1).delete()
        self.p1.delete()
        turn.refresh_from_db()
        assert turn.player is None


class DartModelTests(ModelTestBase):
    def setUp(self):
        self.turn = self.make_turn(1)

    def dart(self, idx, segment, multiplier):
        return Dart.objects.create(turn=self.turn, idx=idx, segment=segment, multiplier=multiplier)

    def test_points_computed_on_save(self):
        cases = [(20, 3, 60), (20, 2, 40), (19, 1, 19), (25, 1, 25), (25, 2, 50), (0, 0, 0)]
        for idx, (segment, multiplier, points) in enumerate(cases, start=1):
            Dart.objects.all().delete()
            dart = self.dart(1, segment, multiplier)
            dart.refresh_from_db()
            assert dart.points == points, (segment, multiplier)
            assert idx

    def test_points_recomputed_on_update(self):
        dart = self.dart(1, 20, 1)
        dart.multiplier = 3
        dart.save(update_fields=['multiplier'])
        dart.refresh_from_db()
        assert dart.points == 60

    def test_invalid_combinations_rejected(self):
        invalid = [(25, 3), (0, 1), (5, 0), (21, 1), (26, 1), (24, 1), (5, 4)]
        for segment, multiplier in invalid:
            self.assert_integrity_error(lambda s=segment, m=multiplier: self.dart(1, s, m))

    def test_idx_range_and_unique(self):
        self.assert_integrity_error(lambda: self.dart(0, 1, 1))
        self.assert_integrity_error(lambda: self.dart(4, 1, 1))
        self.dart(1, 1, 1)
        self.assert_integrity_error(lambda: self.dart(1, 2, 1))

    def test_str(self):
        assert str(self.dart(1, 20, 3)) == 'T20'
        assert str(self.dart(2, 25, 2)) == 'DB'
        assert str(self.dart(3, 25, 1)) == 'SB'


DEMO_PASSWORD = 'demo-pass-123'  # noqa: S105


class SeedDemoTests(TestCase):

    def test_seed_demo_creates_consistent_finished_matches(self):
        from django.core.management import call_command  # noqa: PLC0415
        from io import StringIO  # noqa: PLC0415

        call_command('seed_demo', password=DEMO_PASSWORD, matches=8, stdout=StringIO())
        self.assertEqual(Player.objects.filter(user__username__in=['anna', 'ben', 'fiona']).count(), 3)
        self.assertTrue(get_user_model().objects.get(username='anna').check_password(DEMO_PASSWORD))
        self.assertEqual(Match.objects.count(), 8)
        self.assertTrue(Match.objects.filter(league__isnull=True).exists())
        self.assertTrue(Match.objects.filter(league__name='Friday Night').exists())
        for match in Match.objects.all():
            config = x01.X01Config.from_dict(match.config)
            self.assertEqual(match.status, Match.Status.DONE)
            winner_seat = match.players.get(player=match.winner)
            self.assertEqual(winner_seat.legs_won, config.legs_to_win)
            for leg in match.legs.all():
                remaining = {mp.seat: config.start for mp in match.players.all()}
                for turn in leg.turns.order_by('ord'):
                    darts = [(d.segment, d.multiplier) for d in turn.darts.order_by('idx')]
                    result = x01.apply_turn(remaining[turn.seat], config, darts=darts)
                    self.assertEqual(result.remaining_after, turn.remaining_after)
                    remaining[turn.seat] = turn.remaining_after
                self.assertEqual(remaining[leg.turns.order_by('ord').last().seat], 0)

        # Running it again does not duplicate anything.
        call_command('seed_demo', password=DEMO_PASSWORD, matches=8, stdout=StringIO())
        self.assertEqual(Match.objects.count(), 8)

    def test_seed_demo_needs_a_password(self):
        from django.core.management import CommandError, call_command  # noqa: PLC0415

        with pytest.raises(CommandError):
            call_command('seed_demo')
