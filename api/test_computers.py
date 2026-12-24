from django.contrib.auth.models import User

from api.tests import BASE, ApiTestCase
from games import achievements
from games.testing import WIN_501_SEAT0, quick_match
from player.models import League, Player

CONFIG = {'start': 501, 'inRule': 'straight', 'outRule': 'double', 'legsToWin': 1, 'setsToWin': None}


class ComputerTest(ApiTestCase):

    def setUp(self):
        super().setUp()
        self.computers = list(Player.objects.filter(computer_average__isnull=False).order_by('computer_average'))

    def create(self, *players, **extra):
        body = {'mode': 'x01', 'config': CONFIG, 'playerIds': [p.pk for p in players], **extra}
        return self.client.post(f'{BASE}/matches', body, content_type='application/json')

    def test_the_six_that_are_always_there(self):
        rows = self.client.get(f'{BASE}/computers').json()
        self.assertEqual([r['computerAverage'] for r in rows], [25, 35, 45, 60, 75, 95])
        self.assertEqual([r['id'] for r in rows], [p.pk for p in self.computers])
        self.assertEqual(rows[0]['displayName'], 'Rookie Rita')

    def test_they_are_not_among_the_players(self):
        for query in ('', '?includeInactive=true'):
            rows = self.client.get(f'{BASE}/players{query}').json()
            self.assertFalse({r['id'] for r in rows} & {p.pk for p in self.computers})

    def test_nobody_can_change_or_sign_in_as_one(self):
        pk = self.computers[0].pk
        self.assertEqual(self.client.get(f'{BASE}/players/{pk}/profile').status_code, 404)
        self.assertEqual(self.client.delete(f'{BASE}/players/{pk}').status_code, 404)
        self.assertTrue(all(
            not u.has_usable_password() for u in User.objects.filter(player__computer_average__isnull=False)
        ))

    def test_a_match_needs_a_person(self):
        self.assertEqual(self.create(self.computers[0]).status_code, 400)
        self.assertEqual(self.create(*self.computers[:2]).status_code, 400)
        response = self.create(self.player, self.computers[2])
        self.assertEqual(response.status_code, 201)
        self.assertEqual([p['computerAverage'] for p in response.json()['players']], [None, 45])

    def test_they_join_no_league(self):
        league = League.objects.create(name='Pub')
        league.managers.add(self.player)
        league.players.add(self.player)
        self.assertEqual(self.create(self.player, self.computers[0], leagueId=league.pk).status_code, 400)
        response = self.client.patch(
            f'{BASE}/leagues/{league.pk}', {'playerIds': [self.computers[0].pk]}, content_type='application/json',
        )
        self.assertEqual(response.status_code, 400)

    def test_achievements_ignore_them(self):
        computer = self.computers[0]
        quick_match([self.player, computer], WIN_501_SEAT0)
        results = achievements.evaluate()
        mine = {key for key, standing in results.of_player(self.player.pk).items() if standing.earned}
        self.assertLessEqual({'matches', 'leg', 'max'}, mine)
        self.assertFalse({'wins', 'streak', 'whitewash', 'allround', 'rivals'} & mine)
        self.assertEqual(results.of_player(computer.pk), {})

    def test_losing_to_one_does_not_end_a_streak(self):
        other = self.make_player('Ann')
        quick_match([self.player, other], WIN_501_SEAT0)
        quick_match([self.computers[0], self.player], WIN_501_SEAT0)
        quick_match([self.player, other], WIN_501_SEAT0)
        self.assertEqual(achievements.evaluate().of_player(self.player.pk)['streak'].value, 2)

    def test_any_average_can_be_asked_for(self):
        def ask(average):
            return self.client.post(f'{BASE}/computers', {'average': average}, content_type='application/json')

        first = ask(52)
        self.assertEqual(first.status_code, 200)
        self.assertEqual((first.json()['displayName'], first.json()['computerAverage']), ('Computer 52', 52))
        self.assertEqual(ask(52).json()['id'], first.json()['id'])
        self.assertEqual(ask(45).json()['id'], self.computers[2].pk)
        self.assertEqual(Player.objects.filter(computer_average__isnull=False).count(), 7)
        for wrong in (9, 121, 52.5, None):
            self.assertEqual(ask(wrong).status_code, 422)
