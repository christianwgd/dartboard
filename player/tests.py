from django.contrib import auth
from django.test import TestCase

from player.models import League, Player

User = auth.get_user_model()


class PlayerModelTest(TestCase):

    def setUp(self):
        self.user = User.objects.create(username='alice')
        self.player = Player.objects.create(user=self.user)
        self.league = League.objects.create(name='Pub')
        self.league.players.add(self.player)
        self.league.managers.add(self.player)

    def test_player_str(self):
        self.assertEqual(str(self.player), 'alice')
        self.player.nickname = 'Ace'
        self.player.save()
        self.player.refresh_from_db()
        self.assertEqual(str(self.player), 'Ace')

    def test_league_str(self):
        self.assertEqual(str(self.league), 'Pub')

    def test_league_members(self):
        self.assertEqual(list(self.player.leagues.all()), [self.league])
        self.assertEqual(list(self.player.managed_leagues.all()), [self.league])
