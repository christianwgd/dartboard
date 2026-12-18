from django.conf import settings
from django.contrib import auth
from django.test import Client, TestCase
from faker import Faker

from api.management.commands.export_openapi import DEFAULT_PATH, render_schema

from player.models import League, Player

User = auth.get_user_model()

BASE = '/api/v1'


class ApiTestCase(TestCase):

    def setUp(self):
        self.fake = Faker('de_DE')
        self.password = self.fake.password()
        self.user = self.make_user(is_staff=True)
        self.player = Player.objects.create(user=self.user, nickname='Zed')
        self.client.force_login(self.user)

    def make_user(self, **kwargs):
        return User.objects.create_user(
            username=self.fake.unique.user_name(),
            first_name=self.fake.first_name(),
            last_name=self.fake.last_name(),
            password=self.password,
            **kwargs,
        )

    def make_player(self, nickname=None):
        return Player.objects.create(user=self.make_user(), nickname=nickname)


class AuthTest(ApiTestCase):

    def test_csrf_bootstrap(self):
        client = Client()
        response = client.get(f'{BASE}/auth/csrf')
        self.assertEqual(response.status_code, 200)
        token = response.json()['csrfToken']
        self.assertTrue(token)
        self.assertIn('csrftoken', response.cookies)
        self.assertFalse(response.cookies['csrftoken']['httponly'])

    def test_login_ok(self):
        client = Client(enforce_csrf_checks=True)
        token = client.get(f'{BASE}/auth/csrf').json()['csrfToken']
        response = client.post(
            f'{BASE}/auth/login',
            {'username': self.user.username, 'password': self.password},
            content_type='application/json', HTTP_X_CSRFTOKEN=token,
        )
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json()['username'], self.user.username)
        self.assertEqual(client.get(f'{BASE}/me').status_code, 200)

    def test_login_bad_credentials(self):
        client = Client(enforce_csrf_checks=True)
        token = client.get(f'{BASE}/auth/csrf').json()['csrfToken']
        for username, password in [
            (self.user.username, 'wrong'), ('nobody', self.password),
        ]:
            with self.subTest(username=username):
                response = client.post(
                    f'{BASE}/auth/login', {'username': username, 'password': password},
                    content_type='application/json', HTTP_X_CSRFTOKEN=token,
                )
                self.assertEqual(response.status_code, 400)
                self.assertEqual(response.json(), {'detail': 'Wrong username or password.'})

    def test_csrf_enforced_on_post(self):
        client = Client(enforce_csrf_checks=True)
        client.force_login(self.user)
        token = client.get(f'{BASE}/auth/csrf').json()['csrfToken']
        url = f'{BASE}/auth/logout'
        self.assertEqual(client.post(url).status_code, 403)
        self.assertEqual(client.get(f'{BASE}/me').status_code, 200)
        self.assertEqual(client.post(url, HTTP_X_CSRFTOKEN=token).status_code, 204)
        self.assertEqual(client.get(f'{BASE}/me').status_code, 401)

    def test_login_without_csrf_token_rejected(self):
        client = Client(enforce_csrf_checks=True)
        response = client.post(
            f'{BASE}/auth/login',
            {'username': self.user.username, 'password': self.password},
            content_type='application/json',
        )
        self.assertEqual(response.status_code, 403)

    def test_session_cookie_settings(self):
        self.assertEqual(settings.SESSION_COOKIE_AGE, 90 * 24 * 60 * 60)
        self.assertEqual(settings.SESSION_COOKIE_SAMESITE, 'Lax')
        self.assertFalse(settings.CSRF_COOKIE_HTTPONLY)


class MeTest(ApiTestCase):

    def test_unauthenticated(self):
        response = Client().get(f'{BASE}/me')
        self.assertEqual(response.status_code, 401)
        self.assertIn('detail', response.json())

    def test_me(self):
        response = self.client.get(f'{BASE}/me')
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json(), {
            'id': self.user.pk,
            'username': self.user.username,
            'firstName': self.user.first_name,
            'lastName': self.user.last_name,
            'isStaff': True,
            'player': {
                'id': self.player.pk, 'nickname': 'Zed', 'displayName': 'Zed', 'avatarUrl': None,
            },
        })

    def test_me_without_player(self):
        user = self.make_user()
        self.client.force_login(user)
        self.assertIsNone(self.client.get(f'{BASE}/me').json()['player'])
        response = self.client.patch(
            f'{BASE}/me/player', {'nickname': 'x'}, content_type='application/json',
        )
        self.assertEqual(response.status_code, 404)

    def test_patch_nickname(self):
        cases = [
            ('Bulle', 'Bulle'),
            ('  Spaced  ', 'Spaced'),
            ('', None),
            (None, None),
        ]
        for sent, expected in cases:
            with self.subTest(sent=sent):
                response = self.client.patch(
                    f'{BASE}/me/player', {'nickname': sent}, content_type='application/json',
                )
                self.assertEqual(response.status_code, 200)
                self.assertEqual(response.json()['nickname'], expected)
                self.player.refresh_from_db()
                self.assertEqual(self.player.nickname, expected)

    def test_patch_nickname_too_long(self):
        response = self.client.patch(
            f'{BASE}/me/player', {'nickname': 'x' * 51}, content_type='application/json',
        )
        self.assertEqual(response.status_code, 422)

    def test_patch_requires_login(self):
        response = Client().patch(
            f'{BASE}/me/player', {'nickname': 'x'}, content_type='application/json',
        )
        self.assertEqual(response.status_code, 401)


class PlayerTest(ApiTestCase):

    def test_list_ordered_by_display_name(self):
        other = self.make_player(nickname='alpha')
        third = self.make_player(nickname='Mike')
        response = self.client.get(f'{BASE}/players')
        self.assertEqual(response.status_code, 200)
        self.assertEqual(
            [p['id'] for p in response.json()], [other.pk, third.pk, self.player.pk],
        )
        self.assertEqual(
            [p['displayName'] for p in response.json()], ['alpha', 'Mike', 'Zed'],
        )

    def test_display_name_falls_back_to_username(self):
        other = self.make_player()
        response = self.client.get(f'{BASE}/players/{other.pk}')
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json()['displayName'], other.user.username)

    def test_requires_login(self):
        self.assertEqual(Client().get(f'{BASE}/players').status_code, 401)
        self.assertEqual(Client().get(f'{BASE}/players/{self.player.pk}').status_code, 401)

    def test_not_found(self):
        response = self.client.get(f'{BASE}/players/999999')
        self.assertEqual(response.status_code, 404)
        self.assertIn('detail', response.json())


class LeagueTest(ApiTestCase):

    def setUp(self):
        super().setUp()
        self.other = self.make_player()
        self.league = League.objects.create(name='Pub')
        self.league.players.add(self.player, self.other)
        self.league.managers.add(self.other)

    def test_list(self):
        mine = League.objects.create(name='Aces')
        mine.managers.add(self.player)
        response = self.client.get(f'{BASE}/leagues')
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json(), [
            {'id': mine.pk, 'name': 'Aces', 'playerIds': [], 'managerIds': [self.player.pk], 'isManager': True},
            {
                'id': self.league.pk, 'name': 'Pub',
                'playerIds': sorted([self.player.pk, self.other.pk]),
                'managerIds': [self.other.pk], 'isManager': False,
            },
        ])

    def test_detail(self):
        response = self.client.get(f'{BASE}/leagues/{self.league.pk}')
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json()['name'], 'Pub')
        self.assertFalse(response.json()['isManager'])

    def test_requires_login(self):
        self.assertEqual(Client().get(f'{BASE}/leagues').status_code, 401)
        self.assertEqual(Client().get(f'{BASE}/leagues/{self.league.pk}').status_code, 401)

    def test_not_found(self):
        self.assertEqual(self.client.get(f'{BASE}/leagues/999999').status_code, 404)


class SchemaEndpointTest(TestCase):

    def test_openapi_json_served(self):
        response = Client().get(f'{BASE}/openapi.json')
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json()['info']['title'], 'Dartboard API')


class OpenApiExportTest(TestCase):

    def test_committed_schema_is_current(self):
        self.assertEqual(
            DEFAULT_PATH.read_text(encoding='utf-8'), render_schema(),
            'shared/openapi.json is stale: run `python manage.py export_openapi`.',
        )
