"""
Upgrade tests for the old match tables, driven through the migration executor.

They start from the database of version 1.0.0 (``match`` 0008, ``player`` 0007, no ``games`` tables), fill it with
old matches through the historical models, and walk it up to the latest migrations.
"""
# ruff: noqa: N806
from django.contrib.auth import get_user_model
from django.db import connection
from django.db.migrations.executor import MigrationExecutor
from django.test import TransactionTestCase

V1_STATE = [
    ('match', '0008_remove_match_best_of_match_first_to'),
    ('player', '0007_alter_league_options_alter_player_options_and_more'),
    ('games', None),  # version 1.0.0 had no games tables
]
OLD_TABLES = {'match_match', 'match_leg', 'match_turn'}


def _executor():
    return MigrationExecutor(connection)


def _latest():
    return _executor().loader.graph.leaf_nodes()


def _apps_at(targets):
    return _executor().loader.project_state(targets).apps


class UpgradeTestBase(TransactionTestCase):

    def setUp(self):
        super().setUp()
        _executor().migrate(V1_STATE)
        self.old = _apps_at(V1_STATE[:2])

    def tearDown(self):
        # Leave the shared test database fully migrated for whatever runs next.
        _executor().migrate(_latest())
        super().tearDown()

    def tables(self):
        return set(connection.introspection.table_names())

    # Building old data through the historical models ---------------------------------------------------------

    def make_players(self, *names):
        User = self.old.get_model(*get_user_model()._meta.label.split('.'))
        Player = self.old.get_model('player', 'Player')
        return [Player.objects.create(user=User.objects.create(username=name)) for name in names]

    def old_match(self, league, typus, out, first_to, players, winner, legs):  # noqa: PLR0913
        """``legs`` is a list of ``(winner, [(player, total), ...])``; totals are split over three throws."""
        Match, Leg, Turn = (self.old.get_model('match', n) for n in ('Match', 'Leg', 'Turn'))
        p1, p2 = players
        match = Match.objects.create(
            typus=typus, out=out, first_to=first_to, player1=p1, player2=p2, league=league, winner=winner,
        )
        for leg_no, (leg_winner, turns) in enumerate(legs, start=1):
            leg = Leg.objects.create(match=match, ord=leg_no, winner=leg_winner)
            for turn_no, (player, total) in enumerate(turns, start=1):
                first = min(total, 60)
                second = min(total - first, 60)
                Turn.objects.create(
                    leg=leg, player=player, ord=turn_no,
                    throw1=first, throw2=second, throw3=total - first - second,
                )
        return match

    def old_data(self):
        """Finished, unfinished and odd matches, with and without a league member being around."""
        League = self.old.get_model('player', 'League')
        a, b, c = self.make_players('alice', 'bob', 'carol')
        self.a, self.b, self.c = a, b, c
        self.league = League.objects.create(name='Pub')
        win_a = [(a, 180), (b, 60), (a, 180), (b, 60), (a, 141)]
        win_b = [(b, 180), (a, 26), (b, 180), (a, 26), (b, 141)]
        self.m1 = self.old_match(self.league, '501', 'DO', 2, (a, b), a, [(a, win_a), (b, win_b), (a, win_a)])
        bust = [(b, 100), (c, 60), (b, 100), (c, 60), (b, 140), (c, 60), (b, 101)]
        self.m2 = self.old_match(self.league, '301', 'SO', 1, (b, c), b, [(b, bust)])
        # A deleted opponent (player2 is NULL).
        self.m3 = self.old_match(self.league, '501', 'DO', 1, (a, None), a, [(a, [
            (a, 180), (None, 60), (a, 180), (None, 60), (a, 141),
        ])])
        # Unfinished: nobody won yet.
        self.m4 = self.old_match(self.league, '301', 'DO', 3, (a, c), None, [(None, [(a, 45), (c, 100)])])
        # A match without any leg, and a second league.
        other = League.objects.create(name='Garage')
        self.m5 = self.old_match(other, '701', 'DO', 1, (b, c), None, [])
        return [self.m1, self.m2, self.m3, self.m4, self.m5]


class UpgradeFromV1Tests(UpgradeTestBase):

    def upgrade(self):
        _executor().migrate(_latest())
        # The real models now match the final state.
        from games import models  # noqa: PLC0415
        return models

    def test_everything_arrives_and_old_tables_are_gone(self):
        matches = self.old_data()
        old_turn = self.old.get_model('match', 'Turn')
        old_counts = (
            len(matches), self.old.get_model('match', 'Leg').objects.count(), old_turn.objects.count(),
            sum(t.throw1 + t.throw2 + t.throw3 for t in old_turn.objects.all()),
        )
        assert old_counts[:3] == (5, 6, 29)
        assert OLD_TABLES <= self.tables()

        models = self.upgrade()

        assert models.Match.objects.count() == old_counts[0]
        assert models.Leg.objects.count() == old_counts[1]
        assert models.Turn.objects.count() == old_counts[2]
        assert sum(models.Turn.objects.values_list('total', flat=True)) == old_counts[3]
        assert set(models.Match.objects.values_list('legacy_id', flat=True)) == {m.pk for m in matches}
        assert not (OLD_TABLES & self.tables())
        assert 'games_match' in self.tables()

    def test_status_config_seats_and_legs(self):
        self.old_data()
        models = self.upgrade()
        statuses = {m.legacy_id: m.status for m in models.Match.objects.all()}
        assert statuses == {
            self.m1.pk: 'done', self.m2.pk: 'done', self.m3.pk: 'done', self.m4.pk: 'aborted', self.m5.pk: 'aborted',
        }
        m1 = models.Match.objects.get(legacy_id=self.m1.pk)
        assert m1.config == {
            'start': 501, 'in_rule': 'straight', 'out_rule': 'double', 'legs_to_win': 2, 'sets_to_win': None,
        }
        assert m1.league.name == 'Pub'
        assert m1.winner.user.username == 'alice'
        assert m1.created_at == self.m1.timestamp
        assert [(p.seat, p.player.user.username, p.legs_won) for p in m1.players.all()] == [
            (0, 'alice', 2), (1, 'bob', 1),
        ]
        assert [(leg.ord, leg.starter_seat) for leg in m1.legs.all()] == [(1, 0), (2, 1), (3, 0)]
        m2 = models.Match.objects.get(legacy_id=self.m2.pk)
        assert (m2.config['start'], m2.config['out_rule']) == (301, 'straight')
        assert models.Match.objects.get(legacy_id=self.m5.pk).league.name == 'Garage'

    def test_replay_fills_remaining_bust_and_checkout(self):
        self.old_data()
        models = self.upgrade()
        leg = models.Leg.objects.get(match__legacy_id=self.m2.pk)
        turns = list(leg.turns.order_by('ord'))
        assert [t.remaining_after for t in turns] == [201, 241, 101, 181, 101, 121, 0]
        assert [t.is_bust for t in turns] == [False, False, False, False, True, False, False]
        assert [t.is_checkout for t in turns] == [False] * 6 + [True]
        assert [t.seat for t in turns] == [0, 1, 0, 1, 0, 1, 0]
        assert all(t.legacy for t in turns)

    def test_deleted_player_gets_an_unusable_placeholder(self):
        self.old_data()
        models = self.upgrade()
        m3 = models.Match.objects.get(legacy_id=self.m3.pk)
        seat = m3.players.get(seat=1)
        assert seat.player.user.username == 'deleted-player'
        assert not seat.player.user.has_usable_password()
        assert m3.legs.get().turns.filter(seat=1).count() == 2

    def test_unfinished_match(self):
        self.old_data()
        models = self.upgrade()
        m4 = models.Match.objects.get(legacy_id=self.m4.pk)
        assert m4.winner is None
        leg = m4.legs.get()
        assert leg.winner is None
        assert [t.remaining_after for t in leg.turns.order_by('ord')] == [256, 201]

    def test_odd_rows_are_kept_not_refused(self):
        """An impossible 179, a wrong leg winner and a turn above 180 must neither fail nor be dropped."""
        League = self.old.get_model('player', 'League')
        a, b = self.make_players('alice', 'bob')
        league = League.objects.create(name='Pub')
        self.old_match(league, '501', 'DO', 1, (a, b), b, [(b, [(a, 179), (b, 60)])])
        self.old_match(league, '501', 'DO', 1, (a, b), a, [(a, [(a, 200), (b, 20)])])
        with self.assertLogs('games.legacy', level='WARNING') as logs:
            models = self.upgrade()
        assert models.Match.objects.count() == 2
        assert models.Turn.objects.count() == 4
        assert any('differs from stored winner' in m for m in logs.output)
        assert any('stored as 180' in m for m in logs.output)
        assert sorted(models.Turn.objects.values_list('total', flat=True)) == [20, 60, 179, 180]

    def test_empty_database(self):
        assert not self.old.get_model('match', 'Match').objects.exists()
        models = self.upgrade()
        assert not models.Match.objects.exists()
        assert not (OLD_TABLES & self.tables())

    def test_upgrade_is_idempotent(self):
        self.old_data()
        models = self.upgrade()
        before = models.Match.objects.count()
        _executor().migrate(_latest())
        assert models.Match.objects.count() == before

    def test_going_back_restores_empty_old_tables(self):
        self.old_data()
        self.upgrade()
        _executor().migrate(V1_STATE)
        assert OLD_TABLES <= self.tables()
        assert 'games_match' not in self.tables()


class RefusalTests(UpgradeTestBase):
    """When the copy is not complete the migration must stop and leave the old tables alone."""

    COPIED = [('games', '0005_legacy_id')]
    DROP = [('match', '0009_drop_old_match_tables')]

    def tearDown(self):
        # The data is deliberately broken, so it could not be migrated on; start the next test from clean tables.
        apps = _apps_at(self.COPIED + V1_STATE[:2])
        apps.get_model('games', 'Match').objects.all().delete()
        apps.get_model('match', 'Match').objects.all().delete()
        super().tearDown()

    def counts(self):
        cur = connection.cursor()
        result = {}
        for table in sorted(OLD_TABLES):
            cur.execute(f'SELECT COUNT(*) FROM {table}')  # noqa: S608
            result[table] = cur.fetchone()[0]
        return result

    def tamper_and_refuse(self, tamper):
        self.old_data()
        before = self.counts()
        assert before == {'match_leg': 6, 'match_match': 5, 'match_turn': 29}
        _executor().migrate(self.COPIED)
        tamper(_apps_at(self.COPIED))
        with self.assertRaisesMessage(RuntimeError, 'Refusing to drop the old match tables'):
            _executor().migrate(self.DROP)
        assert OLD_TABLES <= set(connection.introspection.table_names())
        assert self.counts() == before
        assert ('match', '0009_drop_old_match_tables') not in _executor().loader.applied_migrations

    def test_missing_turn(self):
        self.tamper_and_refuse(lambda apps: apps.get_model('games', 'Turn').objects.first().delete())

    def test_missing_leg(self):
        self.tamper_and_refuse(lambda apps: apps.get_model('games', 'Leg').objects.first().delete())

    def test_missing_match(self):
        self.tamper_and_refuse(lambda apps: apps.get_model('games', 'Match').objects.first().delete())

    def test_changed_turn_total(self):
        def tamper(apps):
            Turn = apps.get_model('games', 'Turn')
            turn = Turn.objects.filter(total__lt=100).first()
            Turn.objects.filter(pk=turn.pk).update(total=turn.total + 1)
        self.tamper_and_refuse(tamper)

    def test_lost_link_to_old_match(self):
        def tamper(apps):
            Match = apps.get_model('games', 'Match')
            Match.objects.filter(pk=Match.objects.first().pk).update(legacy_id=None)
        self.tamper_and_refuse(tamper)

    def test_refusal_names_the_numbers(self):
        self.old_data()
        _executor().migrate(self.COPIED)
        apps = _apps_at(self.COPIED)
        apps.get_model('games', 'Turn').objects.first().delete()
        with self.assertRaisesMessage(RuntimeError, 'turns: old 29, new 28'):
            _executor().migrate(self.DROP)
