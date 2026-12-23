from api.test_cricket import CricketTestCase
from api.tests import BASE
from games.models import LegStat, Match, Turn

ATC = {'advance': 'one', 'bull': True, 'legsToWin': 1, 'setsToWin': None}


class AtcTestCase(CricketTestCase):

    def start(self, players=None, expect=201, mode='atc', **config):
        response = self.client.post(f'{BASE}/matches', {
            'mode': mode, 'config': {**ATC, **config}, 'playerIds': players or [self.player.pk, self.other.pk],
        }, content_type='application/json')
        self.assertEqual(response.status_code, expect, response.content)
        return response.json()

    def win_leg(self, match):
        """The starter of the open leg hits everything without a miss, the other one hits nothing."""
        return self.throw(
            match, '1 2 3', '- - -', '4 5 6', '- - -', '7 8 9', '- - -', '10 11 12', '- - -', '13 14 15', '- - -',
            '16 17 18', '- - -', '19 20 25',
        )


class AtcTest(AtcTestCase):

    def test_create(self):
        match = self.start(advance='doubles', bull=False, legsToWin=3)
        self.assertEqual(match['mode'], 'atc')
        self.assertEqual(match['config'], {'advance': 'doubles', 'bull': False, 'legsToWin': 3, 'setsToWin': None})
        self.assertEqual(self.client.get(f'{BASE}/matches').json()[0]['config'], match['config'])

    def test_rules_must_fit_the_game(self):
        self.start(mode='x01', expect=400)
        self.start(mode='cricket', expect=400)
        self.start(advance='all', expect=422)
        self.start(legsToWin=12, expect=422)
        self.assertFalse(Match.objects.exists())

    def test_turns_store_moves_and_hits(self):
        match = self.throw(self.start(advance='multiplier'), 'T1 4 -', '2 1 1', '5 6 -')
        turns = match['legs'][0]['turns']
        stored = [(t['total'], t['marks'], t['remainingAfter']) for t in turns]
        self.assertEqual(stored, [(4, 2, 17), (1, 1, 20), (2, 2, 15)])
        self.assertEqual({(t['isBust'], t['isCheckout']) for t in turns}, {(False, False)})

    def test_needs_darts(self):
        match = self.start()
        self.assertIn('Around the Clock needs the darts', self.turn(match, 0, total=3, expect=422)['detail'])
        self.turn(match, 0, darts=[{'segment': 21, 'multiplier': 1}], expect=422)
        self.assertFalse(Turn.objects.exists())

    def test_legs_match_and_undo(self):
        match = self.win_leg(self.start(legsToWin=2))
        self.assertEqual([leg['winnerSeat'] for leg in match['legs']], [0, None])
        self.assertEqual(match['legs'][1]['starterSeat'], 1)
        match = self.win_leg(self.win_leg(match))
        self.assertEqual((match['status'], match['winnerPlayerId']), ('done', self.player.pk))
        self.assertFalse(LegStat.objects.exists())
        match = self.client.delete(f'{BASE}/matches/{match["id"]}/turns/last').json()
        self.assertEqual((match['status'], match['winnerPlayerId']), ('live', None))
        match = self.throw(match, '19 - -', '- - -', '20 25')
        self.assertEqual((match['status'], match['legs'][-1]['turns'][-1]['dartsUsed']), ('done', 2))

    def test_without_the_bull_twenty_wins(self):
        match = self.throw(self.start([self.player.pk], advance='multiplier', bull=False),
                           'T1 T4 T7', 'T10 T13 T16')
        match = self.throw(match, '19 D20')
        self.assertEqual(match['status'], 'done')

    def test_watching(self):
        match = self.start()
        token = self.client.post(f'{BASE}/matches/{match["id"]}/watch-link').json()['token']
        self.throw(match, '1 - 2')
        seen = self.client.get(f'{BASE}/watch/{token}').json()['match']
        self.assertEqual((seen['mode'], seen['legs'][0]['turns'][0]['remainingAfter']), ('atc', 19))


class AtcStatsTest(AtcTestCase):

    def setUp(self):
        super().setUp()
        self.won = self.win_leg(self.start())
        self.solo = self.throw(self.start([self.player.pk], advance='multiplier', bull=False),
                               'T1 T4 -', 'T7 T10 T13', '- - T16', '19 20')
        self.throw(self.start(), '1 2 3')  # still running

    def get(self, path):
        response = self.client.get(BASE + path)
        self.assertEqual(response.status_code, 200, response.content)
        return response.json()

    def test_totals(self):
        stats = self.get(f'/stats/players/{self.player.pk}/atc')
        numbers = {n['number']: (n['darts'], n['hits']) for n in stats.pop('numbers')}
        recent = stats.pop('recent')
        self.assertEqual(stats, {
            'playerId': self.player.pk, 'matchesPlayed': 2, 'matchesWon': 2, 'legsPlayed': 2, 'legsWon': 2,
            'hitRate': round(100 * 29 / 32, 1), 'bestLeg': 11, 'bestTurn': 9, 'perfectTurns': 8, 'hits': 29,
            'darts': 32,
        })
        self.assertEqual([(r['matchId'], r['avg']) for r in recent], [(self.solo['id'], 72.7), (self.won['id'], 100.0)])
        self.assertEqual((numbers[1], numbers[2], numbers[7], numbers[16], numbers[25]),
                         ((2, 2), (1, 1), (3, 2), (4, 2), (1, 1)))
        self.assertEqual(sum(n[0] for n in numbers.values()), 32)

    def test_never_hit_anything(self):
        stats = self.get(f'/stats/players/{self.other.pk}/atc')
        self.assertEqual((stats['hitRate'], stats['bestLeg'], stats['numbers']),
                         (0.0, None, [{'number': 1, 'darts': 18, 'hits': 0}]))

    def test_trend_and_head_to_head(self):
        trend = self.get(f'/stats/players/{self.player.pk}/trend?metric=hitRate')
        self.assertEqual([p['value'] for p in trend], [100.0, 72.7])
        duel = self.get(f'/stats/head-to-head?a={self.player.pk}&b={self.other.pk}&mode=atc')
        self.assertEqual((duel['matches'], duel['a']['legsWon']), (1, 1))
        self.assertEqual((duel['a']['avg'], duel['b']['avg']), (100.0, 0.0))

    def test_other_games_leave_it_out(self):
        self.assertEqual(self.get(f'/stats/players/{self.player.pk}')['matchesPlayed'], 0)
        self.assertEqual(self.get(f'/stats/players/{self.player.pk}/cricket')['matchesPlayed'], 0)
        self.assertEqual(self.get(f'/stats/players/{self.player.pk}/hits'), [])
