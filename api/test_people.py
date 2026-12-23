import shutil
import tempfile
from io import BytesIO

from avatar.models import Avatar
from django.contrib import auth
from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import Client, override_settings
from PIL import Image

from api.tests import BASE, ApiTestCase
from games.models import Match, MatchPlayer
from player.models import League, Player

User = auth.get_user_model()

ANON, PLAYER, MANAGER, STAFF = 'anonymous', 'player', 'manager', 'staff'
ACTORS = (ANON, PLAYER, MANAGER, STAFF)


def png_bytes(size=(40, 30), fmt='PNG', mode='RGB'):
    out = BytesIO()
    Image.new(mode, size, (200, 30, 30) if mode == 'RGB' else 0).save(out, fmt)
    return out.getvalue()


class PeopleTestCase(ApiTestCase):
    """`self.user` is staff (from the base class); plus a plain player and a league manager."""

    def setUp(self):
        super().setUp()
        self.staff_user = self.user
        self.plain_player = self.make_player('Plain')
        self.manager_player = self.make_player('Boss')
        self.league = League.objects.create(name='Pub')
        self.league.managers.add(self.manager_player)
        self.league.players.add(self.manager_player, self.plain_player)
        self.clients = {ANON: Client()}
        for key, user in (
            (PLAYER, self.plain_player.user), (MANAGER, self.manager_player.user), (STAFF, self.staff_user),
        ):
            client = Client(enforce_csrf_checks=True)
            client.force_login(user)
            client.cookies['csrftoken'] = client.get(f'{BASE}/auth/csrf').json()['csrfToken']
            self.clients[key] = client

    def call(self, actor, method, path, body=None, **extra):
        client = self.clients[actor]
        token = client.cookies['csrftoken'].value if 'csrftoken' in client.cookies else ''
        kwargs = {'HTTP_X_CSRFTOKEN': token, **extra}
        if body is not None:
            kwargs['data'] = body
            kwargs.setdefault('content_type', 'application/json')
        return getattr(client, method)(f'{BASE}{path}', **kwargs)

    def make_guest(self, first='Gast', nickname=None):
        user = User(username=self.fake.unique.user_name(), first_name=first)
        user.set_unusable_password()
        user.save()
        return Player.objects.create(user=user, nickname=nickname)

    def make_match(self, players, created_by=None, **kwargs):
        match = Match.objects.create(created_by=created_by, **kwargs)
        for seat, player in enumerate(players):
            MatchPlayer.objects.create(match=match, player=player, seat=seat)
        return match

    def assert_matrix(self, expected, build):
        """`build(actor)` creates fresh data and returns (method, path, body); `expected` maps actor to status."""
        for actor in ACTORS:
            with self.subTest(actor=actor):
                method, path, body = build(actor)
                response = self.call(actor, method, path, body)
                self.assertEqual(response.status_code, expected[actor], response.content)
                if response.status_code >= 400:
                    self.assertIn('detail', response.json())


class CreatePlayerTest(PeopleTestCase):

    def test_permissions_without_login(self):
        self.assert_matrix(
            {ANON: 401, PLAYER: 201, MANAGER: 201, STAFF: 201},
            lambda actor: ('post', '/players', {'firstName': 'Max'}),
        )

    def test_permissions_with_login(self):
        counter = iter(range(100))
        self.assert_matrix(
            {ANON: 401, PLAYER: 403, MANAGER: 403, STAFF: 201},
            lambda actor: (
                'post', '/players',
                {'firstName': 'Max', 'username': f'max{next(counter)}', 'password': self.password},
            ),
        )

    def test_without_login_has_unusable_password(self):
        response = self.call(PLAYER, 'post', '/players', {'firstName': ' Max ', 'lastName': 'Muster', 'nickname': 'M'})
        self.assertEqual(response.status_code, 201)
        body = response.json()
        user = Player.objects.get(pk=body['id']).user
        self.assertFalse(user.has_usable_password())
        self.assertTrue(user.username.startswith('guest-'))
        self.assertFalse(user.is_staff or user.is_superuser)
        self.assertEqual((user.first_name, user.last_name, body['nickname']), ('Max', 'Muster', 'M'))
        self.assertFalse(body['hasLogin'])
        self.assertIsNone(body['username'])
        names = {User.objects.create_user(f'u{i}').username for i in range(2)}
        again = self.call(PLAYER, 'post', '/players', {'firstName': 'Max'}).json()
        self.assertNotIn(Player.objects.get(pk=again['id']).user.username, names | {user.username})

    def test_with_login_can_sign_in_and_is_no_admin(self):
        response = self.call(STAFF, 'post', '/players', {
            'firstName': 'Eva', 'username': 'eva', 'password': self.password,
            'isStaff': True, 'isSuperuser': True,
        })
        self.assertEqual(response.status_code, 201)
        user = User.objects.get(username='eva')
        self.assertTrue(user.check_password(self.password))
        self.assertFalse(user.is_staff or user.is_superuser)
        self.assertNotIn(self.password, response.content.decode())
        self.assertTrue(Client().login(username='eva', password=self.password))

    def test_validation(self):
        cases = [
            ('missing name', {}, 'Please enter a first name.'),
            ('blank name', {'firstName': '  '}, 'Please enter a first name.'),
            ('long nickname', {'firstName': 'A', 'nickname': 'x' * 51}, 'The nickname can have at most 50 characters.'),
            ('username without password', {'firstName': 'A', 'username': 'abc'}, 'Please enter a password.'),
            ('password without username', {'firstName': 'A', 'password': self.password}, 'Please enter a username.'),
            ('bad username', {'firstName': 'A', 'username': 'a b', 'password': self.password},
             'The username may only contain letters, digits and @ . + - _ characters.'),
            ('taken username', {'firstName': 'A', 'username': self.staff_user.username.upper(),
                                'password': self.password}, 'This username is already taken.'),
            ('short password', {'firstName': 'A', 'username': 'abc', 'password': 'k3#x'}, None),
            ('common password', {'firstName': 'A', 'username': 'abc', 'password': 'password123'}, None),
            ('numeric password', {'firstName': 'A', 'username': 'abc', 'password': '48205917364'}, None),
            ('same as username', {'firstName': 'A', 'username': 'qwertzuiop', 'password': 'qwertzuiop'}, None),
        ]
        before = Player.objects.count()
        for label, body, message in cases:
            with self.subTest(label):
                response = self.call(STAFF, 'post', '/players', body)
                self.assertEqual(response.status_code, 400, response.content)
                detail = response.json()['detail']
                self.assertIsInstance(detail, str)
                if message:
                    self.assertEqual(detail, message)
        self.assertEqual(Player.objects.count(), before)


class UpdatePlayerTest(PeopleTestCase):

    def test_permissions_for_player_with_login(self):
        self.assert_matrix(
            {ANON: 401, PLAYER: 403, MANAGER: 403, STAFF: 200},
            lambda actor: ('patch', f'/players/{self.make_player().pk}', {'firstName': 'Neu'}),
        )

    def test_permissions_for_player_without_login(self):
        self.assert_matrix(
            {ANON: 401, PLAYER: 200, MANAGER: 200, STAFF: 200},
            lambda actor: ('patch', f'/players/{self.make_guest().pk}', {'firstName': 'Neu'}),
        )

    def test_anyone_edits_self(self):
        for actor, player in ((PLAYER, self.plain_player), (MANAGER, self.manager_player)):
            with self.subTest(actor):
                response = self.call(actor, 'patch', f'/players/{player.pk}', {'lastName': 'Neu'})
                self.assertEqual(response.status_code, 200)
                self.assertTrue(response.json()['isSelf'])

    def test_changes_only_sent_fields(self):
        guest = self.make_guest('Gast', 'Gi')
        body = self.call(PLAYER, 'patch', f'/players/{guest.pk}', {'lastName': ' Y ', 'nickname': ''}).json()
        guest.refresh_from_db()
        guest.user.refresh_from_db()
        self.assertEqual((guest.user.first_name, guest.user.last_name, guest.nickname), ('Gast', 'Y', None))
        self.assertEqual(body['displayName'], 'Gast')

    def test_favourite_double(self):
        guest = self.make_guest()
        url = f'/players/{guest.pk}'
        self.assertEqual(self.call(PLAYER, 'patch', url, {'favouriteDouble': 16}).json()['favouriteDouble'], 16)
        # Other changes leave it alone; null takes it back.
        self.assertEqual(self.call(PLAYER, 'patch', url, {'lastName': 'Neu'}).json()['favouriteDouble'], 16)
        self.assertEqual(self.call(PLAYER, 'patch', url, {'favouriteDouble': 7}).status_code, 400)
        self.assertIsNone(self.call(PLAYER, 'patch', url, {'favouriteDouble': None}).json()['favouriteDouble'])

    def test_validation(self):
        guest = self.make_guest()
        for label, body, message in [
            ('blank first name', {'firstName': ' '}, 'Please enter a first name.'),
            ('long last name', {'lastName': 'x' * 151}, 'The last name can have at most 150 characters.'),
        ]:
            with self.subTest(label):
                response = self.call(PLAYER, 'patch', f'/players/{guest.pk}', body)
                self.assertEqual((response.status_code, response.json()['detail']), (400, message))

    def test_unknown_player(self):
        self.assertEqual(self.call(STAFF, 'patch', '/players/99999', {}).status_code, 404)


class LoginAndPasswordTest(PeopleTestCase):

    def test_set_login_permissions(self):
        counter = iter(range(100))
        self.assert_matrix(
            {ANON: 401, PLAYER: 403, MANAGER: 403, STAFF: 200},
            lambda actor: (
                'post', f'/players/{self.make_guest().pk}/login',
                {'username': f'neu{next(counter)}', 'password': self.password},
            ),
        )

    def test_set_login_result(self):
        guest = self.make_guest()
        response = self.call(
            STAFF, 'post', f'/players/{guest.pk}/login', {'username': 'gast', 'password': self.password},
        )
        self.assertEqual(response.status_code, 200)
        self.assertTrue(response.json()['hasLogin'])
        self.assertTrue(Client().login(username='gast', password=self.password))

    def test_set_login_rejections(self):
        guest = self.make_guest()
        with_login = self.make_player()
        for label, pk, body, message in [
            ('already signs in', with_login.pk, {'username': 'x1', 'password': self.password},
             'This player can already sign in.'),
            ('taken', guest.pk, {'username': self.plain_player.user.username, 'password': self.password},
             'This username is already taken.'),
            ('weak', guest.pk, {'username': 'x2', 'password': '12345678'}, None),
        ]:
            with self.subTest(label):
                response = self.call(STAFF, 'post', f'/players/{pk}/login', body)
                self.assertEqual(response.status_code, 400)
                if message:
                    self.assertEqual(response.json()['detail'], message)

    def test_set_password_permissions(self):
        self.assert_matrix(
            {ANON: 401, PLAYER: 403, MANAGER: 403, STAFF: 200},
            lambda actor: ('put', f'/players/{self.make_player().pk}/password', {'password': self.password + 'x'}),
        )

    def test_set_password_rules(self):
        new = self.password + 'new'
        target = self.make_player()
        admin_user = self.make_user(is_staff=True, is_superuser=True)
        admin = Player.objects.create(user=admin_user)
        cases = [
            ('works', target.pk, new, 200),
            ('superuser', admin.pk, new, 403),
            ('self', self.player.pk, new, 403),
            ('no login yet', self.make_guest().pk, new, 400),
            ('weak', target.pk, 'abc', 400),
        ]
        for label, pk, password, status in cases:
            with self.subTest(label):
                response = self.call(STAFF, 'put', f'/players/{pk}/password', {'password': password})
                self.assertEqual(response.status_code, status, response.content)
        target.user.refresh_from_db()
        self.assertTrue(target.user.check_password(new))
        admin_user.refresh_from_db()
        self.assertTrue(admin_user.check_password(self.password))

    def test_change_own_password(self):
        new = self.password + 'new'
        self.assert_matrix(
            {ANON: 401, PLAYER: 200, MANAGER: 200, STAFF: 200},
            lambda actor: ('post', '/me/password', {'currentPassword': self.password, 'newPassword': new}),
        )

    def test_change_own_password_keeps_session_and_hides_passwords(self):
        new = self.password + 'new'
        response = self.call(PLAYER, 'post', '/me/password', {'currentPassword': self.password, 'newPassword': new})
        self.assertEqual(response.status_code, 200)
        self.assertNotIn(new, response.content.decode())
        self.assertEqual(self.call(PLAYER, 'get', '/me').status_code, 200)
        self.plain_player.user.refresh_from_db()
        self.assertTrue(self.plain_player.user.check_password(new))
        self.assertTrue(Client().login(username=self.plain_player.user.username, password=new))

    def test_change_own_password_rejections(self):
        for label, body, message in [
            ('wrong current', {'currentPassword': 'nope', 'newPassword': self.password + 'x'},
             'The current password is wrong.'),
            ('missing current', {'newPassword': self.password + 'x'}, 'The current password is wrong.'),
            ('empty new', {'currentPassword': self.password, 'newPassword': ''}, 'Please enter a password.'),
            ('same', {'currentPassword': self.password, 'newPassword': self.password},
             'The new password must differ from the current one.'),
            ('too short', {'currentPassword': self.password, 'newPassword': 'a1'}, None),
        ]:
            with self.subTest(label):
                response = self.call(PLAYER, 'post', '/me/password', body)
                self.assertEqual(response.status_code, 400)
                if message:
                    self.assertEqual(response.json()['detail'], message)
        self.plain_player.user.refresh_from_db()
        self.assertTrue(self.plain_player.user.check_password(self.password))


class ActiveAndDeleteTest(PeopleTestCase):

    def test_active_permissions(self):
        self.assert_matrix(
            {ANON: 401, PLAYER: 403, MANAGER: 403, STAFF: 200},
            lambda actor: ('put', f'/players/{self.make_player().pk}/active', {'isActive': False}),
        )

    def test_deactivate_hides_from_list_but_keeps_matches(self):
        other = self.make_player('Other')
        match = self.make_match([self.plain_player, other])
        response = self.call(STAFF, 'put', f'/players/{other.pk}/active', {'isActive': False})
        self.assertFalse(response.json()['isActive'])
        ids = [p['id'] for p in self.call(STAFF, 'get', '/players').json()]
        self.assertNotIn(other.pk, ids)
        for actor in (PLAYER, STAFF):
            with self.subTest(actor):
                query = '/players?includeInactive=true'
                listed = {p['id']: p for p in self.call(actor, 'get', query).json()}
                self.assertEqual(other.pk in listed, actor == STAFF)
        self.assertFalse({p['id']: p for p in self.call(STAFF, 'get', '/players?includeInactive=true').json()}[
            other.pk]['isActive'])
        detail = self.call(PLAYER, 'get', f'/matches/{match.pk}').json()
        self.assertIn(other.pk, [p['playerId'] for p in detail['players']])
        self.assertFalse(Client().login(username=other.user.username, password=self.password))
        self.call(STAFF, 'put', f'/players/{other.pk}/active', {'isActive': True})
        self.assertIn(other.pk, [p['id'] for p in self.call(PLAYER, 'get', '/players').json()])

    def test_nobody_removes_themselves_or_a_superuser(self):
        admin_user = self.make_user(is_staff=True, is_superuser=True)
        admin = Player.objects.create(user=admin_user)
        for label, method, suffix, body, pk in [
            ('deactivate self', 'put', '/active', {'isActive': False}, self.player.pk),
            ('delete self', 'delete', '', None, self.player.pk),
            ('deactivate superuser', 'put', '/active', {'isActive': False}, admin.pk),
            ('delete superuser', 'delete', '', None, admin.pk),
        ]:
            with self.subTest(label):
                response = self.call(STAFF, method, f'/players/{pk}{suffix}', body)
                self.assertEqual(response.status_code, 403, response.content)
        self.assertTrue(Player.objects.filter(pk__in=[self.player.pk, admin.pk]).count() == 2)

    def test_delete_permissions(self):
        self.assert_matrix(
            {ANON: 401, PLAYER: 403, MANAGER: 403, STAFF: 204},
            lambda actor: ('delete', f'/players/{self.make_player().pk}', None),
        )

    def test_delete_removes_user_and_avatar(self):
        target = self.make_player()
        user_pk = target.user.pk
        self.assertEqual(self.call(STAFF, 'delete', f'/players/{target.pk}').status_code, 204)
        self.assertFalse(User.objects.filter(pk=user_pk).exists())

    def test_delete_blocked_by_matches(self):
        target = self.make_player()
        self.make_match([target, self.plain_player])
        response = self.call(STAFF, 'delete', f'/players/{target.pk}')
        self.assertEqual(response.status_code, 409)
        self.assertIn('Deactivate', response.json()['detail'])
        self.assertTrue(Player.objects.filter(pk=target.pk).exists())

    def test_unknown_player(self):
        self.assertEqual(self.call(STAFF, 'delete', '/players/99999').status_code, 404)


class AvatarTest(PeopleTestCase):

    def setUp(self):
        super().setUp()
        media = tempfile.mkdtemp()
        self.addCleanup(shutil.rmtree, media, ignore_errors=True)
        override = override_settings(MEDIA_ROOT=media)
        override.enable()
        self.addCleanup(override.disable)

    def upload(self, actor, pk, data, name='a.png', content_type='image/png'):
        client = self.clients[actor]
        token = client.cookies['csrftoken'].value if 'csrftoken' in client.cookies else ''
        return client.post(
            f'{BASE}/players/{pk}/avatar', {'file': SimpleUploadedFile(name, data, content_type)},
            HTTP_X_CSRFTOKEN=token,
        )

    def test_permissions(self):
        for actor, status in {ANON: 401, PLAYER: 403, MANAGER: 403, STAFF: 200}.items():
            with self.subTest(actor):
                target = self.make_player()
                self.assertEqual(self.upload(actor, target.pk, png_bytes()).status_code, status)

    def test_remove_permissions(self):
        self.assert_matrix(
            {ANON: 401, PLAYER: 403, MANAGER: 403, STAFF: 200},
            lambda actor: ('delete', f'/players/{self.make_player().pk}/avatar', None),
        )

    def test_upload_for_self_replaces_and_removes(self):
        first = self.upload(PLAYER, self.plain_player.pk, png_bytes((100, 60)))
        self.assertEqual(first.status_code, 200, first.content)
        url = first.json()['avatarUrl']
        self.assertTrue(url)
        self.assertEqual(Avatar.objects.filter(user=self.plain_player.user).count(), 1)
        listed = {p['id']: p for p in self.call(PLAYER, 'get', '/players').json()}
        self.assertEqual(listed[self.plain_player.pk]['avatarUrl'], url)
        second = self.upload(PLAYER, self.plain_player.pk, png_bytes((50, 50), 'JPEG'), 'b.jpg', 'image/jpeg')
        self.assertEqual(second.status_code, 200)
        self.assertNotEqual(second.json()['avatarUrl'], url)
        self.assertEqual(Avatar.objects.filter(user=self.plain_player.user).count(), 1)
        stored = Avatar.objects.get(user=self.plain_player.user)
        with Image.open(stored.avatar.path) as image:
            self.assertEqual(image.format, 'PNG')
        removed = self.call(PLAYER, 'delete', f'/players/{self.plain_player.pk}/avatar')
        self.assertEqual(removed.status_code, 200)
        self.assertIsNone(removed.json()['avatarUrl'])
        self.assertFalse(Avatar.objects.filter(user=self.plain_player.user).exists())

    def test_accepts_webp_gif(self):
        for fmt in ('GIF', 'WEBP'):
            with self.subTest(fmt):
                response = self.upload(PLAYER, self.plain_player.pk, png_bytes((30, 30), fmt), f'x.{fmt.lower()}')
                self.assertEqual(response.status_code, 200, response.content)

    def test_rejections(self):
        too_big = b'\x89PNG\r\n\x1a\n' + b'0' * (5 * 1024 * 1024)
        cases = [
            ('text file', b'hello', 'This file is not a usable image.'),
            ('html named png', b'<html><script>alert(1)</script></html>', 'This file is not a usable image.'),
            ('truncated png', png_bytes()[:30], 'This file is not a usable image.'),
            ('bmp', png_bytes(fmt='BMP'), 'This file is not a usable image.'),
            ('svg', b'<svg xmlns="http://www.w3.org/2000/svg"/>', 'This file is not a usable image.'),
            ('too big', too_big, 'The image is larger than 5 MB.'),
        ]
        for label, data, message in cases:
            with self.subTest(label):
                response = self.upload(PLAYER, self.plain_player.pk, data)
                self.assertEqual(response.status_code, 400, response.content)
                self.assertTrue(response.json()['detail'].startswith(message))
        self.assertFalse(Avatar.objects.exists())

    def test_missing_file(self):
        response = self.clients[PLAYER].post(
            f'{BASE}/players/{self.plain_player.pk}/avatar', {},
            HTTP_X_CSRFTOKEN=self.clients[PLAYER].cookies['csrftoken'].value,
        )
        self.assertEqual((response.status_code, response.json()['detail']), (400, 'Please choose an image.'))


class LeagueTest(PeopleTestCase):

    def test_create_permissions(self):
        self.assert_matrix(
            {ANON: 401, PLAYER: 201, MANAGER: 201, STAFF: 201},
            lambda actor: ('post', '/leagues', {'name': 'Neu'}),
        )

    def test_creator_becomes_manager_and_member(self):
        other = self.make_player()
        response = self.call(PLAYER, 'post', '/leagues', {'name': ' Liga ', 'playerIds': [other.pk]})
        body = response.json()
        self.assertEqual(response.status_code, 201)
        self.assertEqual(body['name'], 'Liga')
        self.assertEqual(body['managerIds'], [self.plain_player.pk])
        self.assertEqual(body['playerIds'], sorted([self.plain_player.pk, other.pk]))
        self.assertTrue(body['isManager'])

    def test_create_without_player_makes_one(self):
        user = self.make_user()
        client = Client()
        client.force_login(user)
        response = client.post(f'{BASE}/leagues', {'name': 'X'}, content_type='application/json')
        self.assertEqual(response.status_code, 201)
        self.assertTrue(Player.objects.filter(user=user).exists())

    def test_create_validation(self):
        for label, body, message in [
            ('no name', {}, 'Please enter a league name.'),
            ('long', {'name': 'x' * 51}, 'The league name can have at most 50 characters.'),
            ('unknown player', {'name': 'X', 'playerIds': [99999]}, 'Unknown player.'),
        ]:
            with self.subTest(label):
                response = self.call(PLAYER, 'post', '/leagues', body)
                self.assertEqual((response.status_code, response.json()['detail']), (400, message))

    def test_update_permissions(self):
        self.assert_matrix(
            {ANON: 401, PLAYER: 403, MANAGER: 200, STAFF: 200},
            lambda actor: ('patch', f'/leagues/{self.league.pk}', {'name': 'Renamed'}),
        )

    def test_delete_permissions(self):
        def build(actor):
            league = League.objects.create(name='Tmp')
            league.managers.add(self.manager_player)
            return 'delete', f'/leagues/{league.pk}', None
        self.assert_matrix({ANON: 401, PLAYER: 403, MANAGER: 204, STAFF: 204}, build)

    def test_update_members_and_managers(self):
        other = self.make_player()
        response = self.call(MANAGER, 'patch', f'/leagues/{self.league.pk}', {
            'name': 'Neu', 'playerIds': [other.pk], 'managerIds': [self.manager_player.pk, other.pk],
        })
        self.assertEqual(response.status_code, 200, response.content)
        body = response.json()
        self.assertEqual(body['name'], 'Neu')
        self.assertEqual(body['playerIds'], sorted([self.manager_player.pk, other.pk]))
        self.assertEqual(body['managerIds'], sorted([self.manager_player.pk, other.pk]))

    def test_managers_stay_members(self):
        response = self.call(MANAGER, 'patch', f'/leagues/{self.league.pk}', {'playerIds': []})
        self.assertEqual(response.json()['playerIds'], [self.manager_player.pk])

    def test_update_rejections(self):
        for label, body, message in [
            ('no managers', {'managerIds': []}, 'A league needs at least one manager.'),
            ('blank name', {'name': ' '}, 'Please enter a league name.'),
            ('unknown manager', {'managerIds': [99999]}, 'Unknown player.'),
        ]:
            with self.subTest(label):
                response = self.call(STAFF, 'patch', f'/leagues/{self.league.pk}', body)
                self.assertEqual((response.status_code, response.json()['detail']), (400, message))
        self.assertEqual(list(self.league.managers.all()), [self.manager_player])

    def test_unknown_league(self):
        self.assertEqual(self.call(STAFF, 'patch', '/leagues/99999', {}).status_code, 404)
        self.assertEqual(self.call(STAFF, 'delete', '/leagues/99999').status_code, 404)

    def test_delete_keeps_matches(self):
        match = self.make_match([self.plain_player, self.manager_player], league=self.league)
        self.assertEqual(self.call(MANAGER, 'delete', f'/leagues/{self.league.pk}').status_code, 204)
        match.refresh_from_db()
        self.assertIsNone(match.league)
        self.assertEqual(self.call(PLAYER, 'get', f'/matches/{match.pk}').status_code, 200)


class DeleteMatchTest(PeopleTestCase):

    def test_permissions(self):
        def build(actor):
            match = self.make_match([self.plain_player, self.manager_player], created_by=self.make_user())
            return 'delete', f'/matches/{match.pk}', None
        self.assert_matrix({ANON: 401, PLAYER: 403, MANAGER: 403, STAFF: 204}, build)

    def test_creator_may_delete(self):
        for actor, user in ((PLAYER, self.plain_player.user), (MANAGER, self.manager_player.user)):
            with self.subTest(actor):
                match = self.make_match([self.plain_player, self.manager_player], created_by=user)
                self.assertEqual(self.call(actor, 'delete', f'/matches/{match.pk}').status_code, 204)
                self.assertFalse(Match.objects.filter(pk=match.pk).exists())

    def test_unknown_match(self):
        self.assertEqual(self.call(STAFF, 'delete', '/matches/99999').status_code, 404)


class MeAndProfileTest(PeopleTestCase):

    def test_me_creates_missing_player(self):
        user = self.make_user(is_staff=True, is_superuser=True)
        client = Client()
        client.force_login(user)
        body = client.get(f'{BASE}/me').json()
        self.assertIsNotNone(body['player'])
        self.assertEqual(Player.objects.filter(user=user).count(), 1)
        self.assertEqual(client.get(f'{BASE}/me').json()['player']['id'], body['player']['id'])

    def test_profile_flags(self):
        guest = self.make_guest()
        other = self.make_player()
        cases = [
            # actor, player, expected flags
            (PLAYER, self.plain_player, {
                'isSelf': True, 'canEdit': True, 'canDeactivate': False, 'canChangeAvatar': True,
                'canSetLogin': False, 'canSetPassword': False,
            }),
            (PLAYER, other, {'isSelf': False, 'canEdit': False, 'canDeactivate': False, 'canChangeAvatar': False}),
            (PLAYER, guest, {'canEdit': True, 'canChangeAvatar': False, 'canSetLogin': False}),
            (STAFF, other, {'canEdit': True, 'canDeactivate': True, 'canDelete': True, 'canSetPassword': True,
                          'canSetLogin': False}),
            (STAFF, guest, {'canSetLogin': True, 'canSetPassword': False}),
            (STAFF, self.player, {'isSelf': True, 'canDeactivate': False, 'canDelete': False, 'canSetPassword': False}),
        ]
        for actor, player, flags in cases:
            with self.subTest(actor=actor, player=player.pk):
                body = self.call(actor, 'get', f'/players/{player.pk}/profile').json()
                for key, value in flags.items():
                    self.assertEqual(body[key], value, key)

    def test_username_visibility(self):
        other = self.make_player()
        self.assertIsNone(self.call(PLAYER, 'get', f'/players/{other.pk}/profile').json()['username'])
        shown = self.call(STAFF, 'get', f'/players/{other.pk}/profile').json()['username']
        self.assertEqual(shown, other.user.username)
        self.assertEqual(
            self.call(PLAYER, 'get', f'/players/{self.plain_player.pk}/profile').json()['username'],
            self.plain_player.user.username,
        )

    def test_profile_requires_sign_in(self):
        self.assertEqual(self.call(ANON, 'get', f'/players/{self.plain_player.pk}/profile').status_code, 401)
