import uuid
from io import StringIO

from django.core.management import call_command
from django.db import connection
from django.test.utils import CaptureQueriesContext

from api.tests import BASE, MatchApiTestCase
from games.models import LegStat, Match, MatchPlayer, Turn
from games.testing import WIN_501_SEAT0, quick_match

CRICKET = {'scoring': 'standard', 'legsToWin': 1, 'setsToWin': None}


def darts(text):
    """``'T20 19 DB -'`` as the API takes it; ``-`` is a miss."""
    out = []
    for name in text.split():
        if name == '-':
            out.append({'segment': 0, 'multiplier': 0})
        elif name == 'DB':
            out.append({'segment': 25, 'multiplier': 2})
        else:
            out.append({'segment': int(name.lstrip('DT')), 'multiplier': {'D': 2, 'T': 3}.get(name[0], 1)})
    return out


class CricketTestCase(MatchApiTestCase):

    def start(self, players=None, expect=201, mode='cricket', **config):
        response = self.client.post(f'{BASE}/matches', {
            'mode': mode, 'config': {**CRICKET, **config},
            'playerIds': players or [self.player.pk, self.other.pk],
        }, content_type='application/json')
        self.assertEqual(response.status_code, expect, response.content)
        return response.json()

    def throw(self, match, *turns):
        """Record turns from the seat that is up, in order."""
        for text in turns:
            leg = match['legs'][-1]
            seat = (leg['starterSeat'] + len(leg['turns'])) % len(match['players'])
            match = self.turn(match, seat, darts=darts(text))
        return match

    def win_leg(self, match):
        """The starter of the open leg closes everything, the other one misses."""
        return self.throw(match, 'T20 T19 T18', '- - -', 'T17 T16 T15', '- - -', 'DB 25')


class CricketTest(CricketTestCase):

    def test_create(self):
        match = self.start(scoring='cutthroat', legsToWin=3)
        self.assertEqual(match['mode'], 'cricket')
        self.assertEqual(match['config'], {'scoring': 'cutthroat', 'legsToWin': 3, 'setsToWin': None})
        self.assertEqual(self.client.get(f'{BASE}/matches').json()[0]['config'], match['config'])

    def test_rules_must_fit_the_game(self):
        self.start(mode='x01', expect=400)
        self.start(scoring='most', expect=422)
        self.start(legsToWin=12, expect=422)
        x01 = {'start': 501, 'inRule': 'straight', 'outRule': 'double', 'legsToWin': 1, 'setsToWin': None}
        response = self.client.post(
            f'{BASE}/matches', {'mode': 'cricket', 'config': x01, 'playerIds': [self.player.pk]},
            content_type='application/json',
        )
        self.assertEqual(response.status_code, 400)
        self.assertFalse(Match.objects.exists())

    def test_turns_store_marks_and_points(self):
        match = self.throw(self.start(), 'T20 T20 5', 'T20 20 19')
        first, second = match['legs'][0]['turns']
        self.assertEqual((first['marks'], first['total'], first['isCheckout'], first['isBust']), (6, 60, False, False))
        # The second player closes 20, so their fourth mark there is dead.
        self.assertEqual((second['marks'], second['total']), (4, 0))
        self.assertEqual(first['darts'], darts('T20 T20 5'))

    def test_cutthroat_total_counts_points_once(self):
        third = self.make_player(nickname='Cee')
        match = self.start([self.player.pk, self.other.pk, third.pk], scoring='cutthroat')
        match = self.throw(match, 'T20 T20 T20')
        self.assertEqual(match['legs'][0]['turns'][0]['total'], 120)

    def test_needs_darts(self):
        match = self.start()
        error = self.turn(match, 0, total=60, expect=422)
        self.assertIn('Cricket needs the darts', error['detail'])
        self.turn(match, 0, darts=[{'segment': 25, 'multiplier': 3}], expect=422)
        self.assertFalse(Turn.objects.exists())

    def test_retry_and_wrong_seat(self):
        match, turn_id = self.start(), uuid.uuid4()
        self.turn(match, 0, darts=darts('T20'), turn_id=turn_id)
        again = self.turn(match, 0, darts=darts('T20'), turn_id=turn_id, expect=200)
        self.assertEqual(len(again['legs'][0]['turns']), 1)
        self.turn(match, 0, darts=darts('T19'), expect=409)

    def test_legs_and_match(self):
        match = self.win_leg(self.start(legsToWin=2))
        self.assertEqual([leg['winnerSeat'] for leg in match['legs']], [0, None])
        self.assertEqual(match['legs'][1]['starterSeat'], 1)
        match = self.win_leg(match)
        self.assertEqual([p['legsWon'] for p in match['players']], [1, 1])
        match = self.win_leg(match)
        self.assertEqual((match['status'], match['winnerPlayerId']), ('done', self.player.pk))
        self.turn(match, 1, darts=darts('20'), expect=409)

    def test_sets(self):
        match = self.win_leg(self.start(setsToWin=2))
        self.assertEqual([p['setsWon'] for p in match['players']], [1, 0])
        self.assertEqual(match['legs'][1]['setNo'], 2)

    def test_no_dart_after_the_win(self):
        match = self.throw(self.start(), 'T20 T19 T18', '- - -', 'T17 T16 T15', '- - -')
        self.turn(match, 0, darts=darts('DB 25 20'), expect=422)

    def test_undo_reopens_the_match(self):
        match = self.win_leg(self.start())
        url = f'{BASE}/matches/{match["id"]}/turns/last'
        match = self.client.delete(url).json()
        self.assertEqual((match['status'], match['winnerPlayerId'], len(match['legs'][0]['turns'])), ('live', None, 4))
        # The marks are those from before the undone turn: the bull is still open.
        match = self.throw(match, '25 25 -', '- - -', '25')
        self.assertEqual([t['marks'] for t in match['legs'][0]['turns']][-3:], [2, 0, 1])
        self.assertEqual(match['status'], 'done')

    def test_long_legs_need_no_more_queries(self):
        def queries(match):
            with CaptureQueriesContext(connection) as seen:
                match = self.throw(match, '- - -')
            return match, len(seen)

        match, early = queries(self.throw(self.start(), '- - -', '- - -'))
        _, late = queries(self.throw(match, *['- - -'] * 13))
        self.assertEqual(early, late)

    def test_watching(self):
        match = self.start()
        token = self.client.post(f'{BASE}/matches/{match["id"]}/watch-link').json()['token']
        self.throw(match, 'T20 T20 -')
        seen = self.client.get(f'{BASE}/watch/{token}').json()['match']
        self.assertEqual((seen['mode'], seen['legs'][0]['turns'][0]['marks']), ('cricket', 6))

    def test_x01_statistics_leave_cricket_out(self):
        me, bee = self.player, self.other
        quick_match([me, bee], WIN_501_SEAT0)
        paths = [f'/stats/players/{me.pk}', f'/stats/players/{me.pk}/hits',
                 f'/stats/players/{me.pk}/trend?metric=avg&bucket=match', f'/stats/head-to-head?a={me.pk}&b={bee.pk}']

        def stats():
            replies = [self.client.get(BASE + path) for path in paths]
            self.assertEqual([r.status_code for r in replies], [200] * 4)
            return [r.json() for r in replies]

        before = stats()
        self.win_leg(self.start())
        self.assertEqual(MatchPlayer.objects.filter(player=me).count(), 2)
        self.assertEqual(stats(), before)
        call_command('rebuild_legstats', stdout=StringIO())
        self.assertEqual(LegStat.objects.filter(match__mode='cricket').count(), 0)
        self.assertEqual(stats(), before)


class CricketStatsTest(CricketTestCase):
    """Numbers over two finished matches: the player throws 17 darts for 31 marks."""

    def setUp(self):
        super().setUp()
        self.won = self.win_leg(self.start())
        # The other one wins this: seat 0 throws 9 marks, 1 mark and a miss; seat 1 closes everything.
        self.lost = self.throw(
            self.start(), 'T20 T19 T18', 'T20 T19 T18', '17 - -', 'T17 T16 T15', '- - -', 'DB 25',
        )
        self.assertEqual(self.lost['winnerPlayerId'], self.other.pk)
        self.throw(self.start(), 'T20 T20 T20')  # still running
        aborted = self.throw(self.start(), 'T20 T20 T20')
        self.client.post(f'{BASE}/matches/{aborted["id"]}/abort')

    def get(self, path, expect=200):
        response = self.client.get(BASE + path)
        self.assertEqual(response.status_code, expect, response.content)
        return response.json()

    def test_totals(self):
        stats = self.get(f'/stats/players/{self.player.pk}/cricket')
        recent = stats.pop('recent')
        self.assertEqual(stats, {
            'playerId': self.player.pk, 'matchesPlayed': 2, 'matchesWon': 1, 'legsPlayed': 2, 'legsWon': 1,
            'mpr': round(3 * 31 / 17, 2), 'bestLeg': 8, 'bestTurn': 9, 'count9': 3, 'count5': 3, 'marks': 31,
            'darts': 17,
        })
        self.assertEqual([(r['matchId'], r['won'], r['avg'], r['legsWon'], r['opponentIds']) for r in recent], [
            (self.lost['id'], False, round(30 / 9, 2), 0, [self.other.pk]),
            (self.won['id'], True, round(63 / 8, 2), 1, [self.other.pk]),
        ])

    def test_nothing_played(self):
        stats = self.get(f'/stats/players/{self.make_player().pk}/cricket')
        self.assertEqual((stats['matchesPlayed'], stats['mpr'], stats['bestLeg'], stats['recent']), (0, None, None, []))
        self.get('/stats/players/999999/cricket', expect=404)

    def test_filters(self):
        path = f'/stats/players/{self.player.pk}/cricket'
        self.assertEqual(self.get(path + '?from=2999-01-01T00:00:00Z')['matchesPlayed'], 0)
        self.assertEqual(self.get(path + '?to=2000-01-01T00:00:00Z')['matchesPlayed'], 0)
        self.assertEqual(self.get(path + '?from=2000-01-01T00:00:00Z')['matchesPlayed'], 2)
        self.assertEqual(self.get(path + '?leagueId=999999')['matchesPlayed'], 0)

    def test_trend(self):
        path = f'/stats/players/{self.player.pk}/trend?metric=mpr&bucket='
        self.assertEqual([(p['value'], p['n']) for p in self.get(path + 'match')], [(7.88, 1), (3.33, 1)])
        self.assertEqual([(p['value'], p['n']) for p in self.get(path + 'month')], [(5.47, 2)])

    def test_hits_and_head_to_head(self):
        hits = self.get(f'/stats/players/{self.player.pk}/hits?mode=cricket')
        self.assertEqual(hits[0], {'segment': 0, 'multiplier': 0, 'n': 5})
        self.assertIn({'segment': 20, 'multiplier': 3, 'n': 2}, hits)
        self.assertEqual(sum(h['n'] for h in hits), 17)
        self.assertEqual(self.get(f'/stats/players/{self.player.pk}/hits'), [])
        duel = self.get(f'/stats/head-to-head?a={self.player.pk}&b={self.other.pk}&mode=cricket')
        self.assertEqual(duel['matches'], 2)
        self.assertEqual([(duel[s]['matchesWon'], duel[s]['legsWon'], duel[s]['avg']) for s in 'ab'],
                         [(1, 1, 5.47), (1, 1, round(3 * 21 / 14, 2))])
        self.assertEqual(self.get(f'/stats/head-to-head?a={self.player.pk}&b={self.other.pk}')['matches'], 0)

    def test_undoing_the_win_takes_the_match_out(self):
        self.client.delete(f'{BASE}/matches/{self.won["id"]}/turns/last')
        self.assertEqual(self.get(f'/stats/players/{self.player.pk}/cricket')['matchesPlayed'], 1)

    def test_queries_do_not_grow(self):
        def queries():
            with CaptureQueriesContext(connection) as seen:
                self.get(f'/stats/players/{self.player.pk}/cricket')
            return len(seen)

        before = queries()
        for _ in range(3):
            self.win_leg(self.start())
        self.assertEqual(queries(), before)
