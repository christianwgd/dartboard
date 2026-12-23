from datetime import datetime, timedelta
from zoneinfo import ZoneInfo

from django.db import connection
from django.test import SimpleTestCase
from django.test.utils import CaptureQueriesContext

from api.tests import BASE, ApiTestCase
from games import achievements, atc, cricket, services, x01
from games.achievements import MEDALS, _course
from games.models import Match
from games.testing import WIN_501_SEAT0, move_to, play, quick_match

BERLIN = ZoneInfo('Europe/Berlin')
NOON = datetime(2026, 3, 2, 12, tzinfo=BERLIN)
T20, D20, BULL = (20, 3), (20, 2), (25, 2)
MISS = (0, 0)


class MedalTest(SimpleTestCase):

    def test_the_catalogue_is_sound(self):
        self.assertEqual(len({m.key for m in MEDALS}), len(MEDALS))
        self.assertEqual(len({m.name for m in MEDALS}), len(MEDALS))
        for medal in MEDALS:
            with self.subTest(medal.key):
                harder = sorted(medal.goals, reverse=medal.kind == achievements.LEAST)
                self.assertEqual(list(medal.goals), harder)
                self.assertLessEqual(len(medal.glyph), 4)
                texts = [medal.text(goal) for goal in medal.goals]
                self.assertEqual(len(set(texts)), len(texts))
                self.assertNotIn('{', ''.join(texts))
                self.assertFalse(any(text.endswith('.') for text in texts))


class CourseTest(SimpleTestCase):
    """How a match was won: without losing a leg, in the decider, after being two behind."""

    def check(self, legs, expected, **config):
        self.assertEqual(_course({'legs_to_win': 1, **config}, legs, 'a'), expected)

    def test_courses(self):
        for legs, need, expected in [
            ('a', 1, (False, False, False)),
            ('aa', 2, (True, False, False)),
            ('aba', 2, (False, True, False)),
            ('bbaaa', 3, (False, True, True)),
            ('abaa', 3, (False, False, False)),
            ('bbaaca', 4, (False, False, True)),
        ]:
            with self.subTest(legs):
                self.check(list(legs), expected, legs_to_win=need)

    def test_sets(self):
        # First to 2 sets of 2 legs: 0-1 and then 2-1, the last set in straight legs.
        self.check(list('bbaaaa'), (False, False, False), legs_to_win=2, sets_to_win=2)
        self.check(list('bbaaaba'), (False, True, False), legs_to_win=2, sets_to_win=2)
        # Two legs behind in one set is not two sets behind.
        self.check(list('bbaaaa'), (False, False, False), legs_to_win=2, sets_to_win=2)
        self.check(list('bbbbaaaaaa'), (False, False, True), legs_to_win=2, sets_to_win=3)

    def test_old_matches_have_no_legs_or_rules(self):
        self.assertEqual(_course({}, [], 'a'), (False, False, False))


class AchievementTest(ApiTestCase):

    def setUp(self):
        super().setUp()
        self.addCleanup(self.forget)
        self.forget()
        self.other = self.make_player('Ann')
        self.days = 0

    @staticmethod
    def forget():
        achievements._kept = (None, None)

    def levels(self, player=None):
        mine = achievements.evaluate().of_player((player or self.player).pk)
        return {key: len(s.earned) for key, s in mine.items() if s.earned}

    def value(self, key, player=None):
        return achievements.evaluate().of_player((player or self.player).pk)[key].value

    def match(self, script, players=None, at=None, **kwargs):
        match = quick_match(players or [self.player, self.other], script, **kwargs)
        self.days += 1
        move_to(match, at or NOON + timedelta(days=self.days))
        return match

    def game(self, config, script, players=None):
        match = services.create_match(None, config, [p.pk for p in players or [self.player, self.other]])
        play(match.pk, script)
        match.refresh_from_db()
        self.assertEqual(match.status, Match.Status.DONE)
        return match

    def test_nothing_yet(self):
        self.assertEqual(achievements.evaluate().awards, [])

    def test_a_nine_darter(self):
        self.match(WIN_501_SEAT0)
        self.assertEqual(self.levels(), {
            'ton': 1, 'big': 1, 'max': 1, 'average': 6, 'leg': 6, 'checkout': 5, 'clinical': 1,
            'wins': 1, 'matches': 1,
        })
        self.assertEqual(self.levels(self.other), {'matches': 1, 'average': 3})

    def test_two_levels_in_one_match_are_one_award(self):
        match = self.match(WIN_501_SEAT0)
        awards = [a for a in achievements.evaluate().of_match(match.pk) if a.medal.key == 'leg']
        self.assertEqual([(a.level, a.player_id) for a in awards], [(6, self.player.pk)])

    def test_finishes(self):
        for finish in (D20, (1, 2), BULL, (1, 2)):
            start = finish[0] * 2 + 121  # 1, T20 and 60 leave the double
            self.match([(0, [(1, 1), T20, T20]), (1, 0), (0, [finish])], start=start)
        self.assertEqual(self.value('doubles'), 3)
        self.assertEqual(self.levels()['doubles'], 1)
        self.assertEqual((self.value('bull'), self.value('madhouse')), (1, 2))

    def test_finishes_need_a_double(self):
        self.match([(0, [T20, T20, (25, 1)])], start=145, out_rule='straight')
        self.assertNotIn('bull', self.levels())
        self.assertNotIn('clinical', self.levels())

    def test_a_stubborn_double(self):
        turns = [(0, [T20, T20, (1, 1)])]
        for _ in range(3):
            turns += [(1, 0), (0, [MISS] * 3)]
        self.match([*turns, (1, 0), (0, [D20])], start=161)
        levels = self.levels()
        self.assertEqual((levels['stubborn'], levels['wall']), (1, 1))
        self.assertNotIn('clinical', levels)

    def test_tricks(self):
        self.match([
            (0, [(20, 1), (20, 2), (20, 3)]), (1, [T20, T20, T20]),
            (0, [(25, 1), (25, 2), (25, 1)]), (1, [(20, 1), (1, 1), (5, 1)]),
            (0, [(5, 2), (5, 2), (5, 2)]), (1, [(20, 1), (5, 2), (1, 1)]),
            (0, [(5, 1), (5, 1), (5, 1)]), (1, [(7, 3), (7, 3), (7, 3)]),
            (0, [(18, 1), (6, 1), (2, 1)]), (1, [(4, 1), (4, 2), (20, 1)]),
            (0, [T20, T20]),
        ], start=411, out_rule='master')
        tricks = {'shanghai', 'hattrick', 'bed', 'breakfast', 'wall'}
        self.assertEqual(tricks & set(self.levels()), {'shanghai', 'hattrick', 'bed'})
        self.assertEqual(tricks & set(self.levels(self.other)), {'bed', 'breakfast'})
        self.assertEqual((self.value('bed', self.other), self.value('breakfast', self.other)), (1, 1))

    def test_cricket(self):
        config = cricket.CricketConfig(scoring='none')
        nine = [[(20, 3), (19, 3), (18, 3)], [(17, 3), (16, 3), (15, 3)]]
        self.game(config, [(0, nine[0]), (1, [MISS] * 3), (0, nine[1]), (1, [MISS] * 3), (0, [(25, 2), (25, 1)])])
        levels = self.levels()
        self.assertEqual((levels['ninemarks'], levels['marksman']), (1, 5))
        self.assertAlmostEqual(self.value('marksman'), 63 / 8)
        self.assertNotIn('average', levels)
        self.assertNotIn('wall', self.levels(self.other))  # a miss is normal in Cricket

    def test_around_the_clock(self):
        script = []
        for first in range(1, 20, 3):
            script.append((0, [(n if n <= 20 else 25, 1) for n in range(first, first + 3)]))
            script.append((1, [MISS] * 3))
        self.game(atc.AtcConfig(), script[:-1])
        levels = self.levels()
        self.assertEqual((levels['perfect'], levels['round']), (1, 5))
        self.assertEqual(self.value('round'), 21)

    def test_round_trip_needs_every_number(self):
        script = [(0, [(1, 3), (4, 3), (7, 3)]), (1, [MISS] * 3), (0, [(10, 3), (13, 3), (16, 3)]), (1, [MISS] * 3),
                  (0, [(19, 2), (25, 1)])]
        self.game(atc.AtcConfig(advance='multiplier'), script)
        self.assertNotIn('round', self.levels())

    def test_all_rounder(self):
        self.match(WIN_501_SEAT0)
        self.game(cricket.CricketConfig(scoring='none'), [
            (0, [(20, 3), (19, 3), (18, 3)]), (1, [MISS] * 3), (0, [(17, 3), (16, 3), (15, 3)]), (1, [MISS] * 3),
            (0, [(25, 2), (25, 1)]),
        ])
        self.assertEqual(self.value('allround'), 2)
        self.game(atc.AtcConfig(advance='multiplier', bull=False), [
            (0, [(1, 3), (4, 3), (7, 3)]), (1, [MISS] * 3), (0, [(10, 3), (13, 3), (16, 3)]), (1, [MISS] * 3),
            (0, [(19, 2)]),
        ])
        self.assertEqual(self.levels()['allround'], 1)

    def test_streaks_end_with_a_loss(self):
        lose = [(0, 0), (1, [T20, T20, D20])]
        for script in ([(0, [T20, T20, D20])], [(0, [T20, T20, D20])], lose, [(0, [T20, T20, D20])]):
            self.match(script, start=160)
        self.assertEqual(self.value('streak'), 2)
        self.assertEqual(self.value('wins'), 3)

    def test_practice_alone_wins_nothing(self):
        self.match([(0, [T20, T20, D20])], players=[self.player], start=160)
        self.assertFalse({'wins', 'streak'} & set(self.levels()))
        self.assertEqual(self.levels()['matches'], 1)

    def test_robbery_and_crowd(self):
        players = [self.player, self.other, self.make_player(), self.make_player()]
        # Ann averages more, the winner finishes first.
        self.match([(0, 0), (1, 100), (2, 0), (3, 0), (0, [T20, T20, D20])], players=players, start=160)
        levels = self.levels()
        self.assertEqual((levels['robbery'], levels['crowd'], levels['rivals']), (1, 1, 1))

    def test_days_and_nights(self):
        win = [(0, [T20, T20, D20])]
        for at in (
            datetime(2026, 3, 1, 23, 30, tzinfo=BERLIN), datetime(2026, 3, 2, 0, 30, tzinfo=BERLIN),
            datetime(2026, 3, 2, 12, tzinfo=BERLIN), datetime(2026, 3, 2, 5, tzinfo=BERLIN),
        ):
            self.match(win, at=at, start=160)
        self.assertEqual((self.value('days'), self.value('marathon'), self.value('night')), (2, 3, 1))

    def test_the_first_match_that_reached_it_counts(self):
        late = self.match(WIN_501_SEAT0, at=NOON + timedelta(days=9))
        early = self.match(WIN_501_SEAT0, at=NOON)
        earned = achievements.evaluate().of_player(self.player.pk)['max'].earned
        self.assertEqual([e.match_id for e in earned], [early.pk])
        self.assertNotIn(late.pk, [e.match_id for e in earned])

    def test_undo_and_delete_take_it_back(self):
        match = self.match(WIN_501_SEAT0)
        self.assertTrue(achievements.results().of_match(match.pk))
        services.undo_last_turn(match.pk)
        self.assertEqual(achievements.results().awards, [])
        play(match.pk, [(0, [T20, (19, 3), (12, 2)])])
        self.assertTrue(achievements.results().of_match(match.pk))
        match.delete()
        self.assertEqual(achievements.results().awards, [])

    def test_results_are_kept_until_a_match_is_finished(self):
        self.match(WIN_501_SEAT0)
        first = achievements.results()
        with CaptureQueriesContext(connection) as queries:
            self.assertIs(achievements.results(), first)
        self.assertEqual(len(queries), 1)
        self.match(WIN_501_SEAT0)
        self.assertIsNot(achievements.results(), first)

    def test_the_number_of_queries_is_fixed(self):
        self.match(WIN_501_SEAT0)
        with CaptureQueriesContext(connection) as one:
            achievements.evaluate()
        for _ in range(4):
            self.match(WIN_501_SEAT0)
        with CaptureQueriesContext(connection) as many:
            achievements.evaluate()
        self.assertEqual(len(one), len(many))

    # The API

    def test_player_endpoint(self):
        match = self.match(WIN_501_SEAT0)
        body = self.client.get(f'{BASE}/achievements/players/{self.player.pk}').json()
        self.assertEqual([a['key'] for a in body], [m.key for m in MEDALS])
        maximum = next(a for a in body if a['key'] == 'max')
        self.assertEqual((maximum['level'], maximum['value'], maximum['matchId']), (1, 2, match.pk))
        self.assertEqual(maximum['texts'][:2], ['Throw a 180', 'Throw 5 scores of 180'])
        self.assertEqual(maximum['holders'], [{'playerId': self.player.pk, 'level': 1}])
        self.assertEqual(self.client.get(f'{BASE}/achievements/players/99999').status_code, 404)

    def test_a_player_without_matches(self):
        body = self.client.get(f'{BASE}/achievements/players/{self.make_player().pk}').json()
        self.assertEqual({(a['level'], a['value']) for a in body}, {(0, None)})

    def test_match_and_latest_endpoints(self):
        match = self.match(WIN_501_SEAT0)
        body = self.client.get(f'{BASE}/matches/{match.pk}/achievements').json()
        self.assertEqual({a['playerId'] for a in body}, {self.player.pk, self.other.pk})
        self.assertEqual(body[0]['holders'], 1)
        latest = self.client.get(f'{BASE}/achievements/latest').json()
        self.assertEqual(sorted(a['playerId'] for a in latest), sorted([self.player.pk, self.other.pk]))
        live = services.create_match(None, x01.X01Config(), [self.player.pk])
        self.assertEqual(self.client.get(f'{BASE}/matches/{live.pk}/achievements').json(), [])
        self.assertEqual(self.client.get(f'{BASE}/matches/99999/achievements').status_code, 404)

    def test_signed_out(self):
        self.client.logout()
        for path in ('/achievements/latest', f'/achievements/players/{self.player.pk}', '/matches/1/achievements'):
            self.assertEqual(self.client.get(f'{BASE}{path}').status_code, 401)

    def test_watchers_see_them_when_the_match_is_over(self):
        match = services.create_match(self.user, x01.X01Config(), [self.player.pk, self.other.pk])
        token = self.client.post(f'{BASE}/matches/{match.pk}/watch-link', headers={
            'X-CSRFToken': self.client.get(f'{BASE}/auth/csrf').json()['csrfToken'],
        }).json()['token']
        self.client.logout()
        self.assertEqual(self.client.get(f'{BASE}/watch/{token}').json()['awards'], [])
        play(match.pk, WIN_501_SEAT0)
        awards = self.client.get(f'{BASE}/watch/{token}').json()['awards']
        self.assertIn('max', [a['key'] for a in awards])
