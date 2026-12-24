from django.conf import settings
from django.contrib import auth
from django.db import connection
from django.test import Client, TestCase
from django.test.utils import CaptureQueriesContext
import uuid
from datetime import timedelta

from django.utils import timezone
from faker import Faker

from api.management.commands.export_openapi import DEFAULT_PATH, render_schema

from games.models import Dart, Leg, Match, MatchPlayer, Turn
from games.testing import WIN_501_SEAT0, move_to, quick_match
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
                'id': self.player.pk, 'nickname': 'Zed', 'displayName': 'Zed', 'avatarUrl': None, 'isActive': True,
                'favouriteDouble': None, 'computerAverage': None,
            },
        })

    def test_me_without_player(self):
        user = self.make_user()
        self.client.force_login(user)
        # The first superuser of a fresh install has no player yet; /me adds one.
        player = self.client.get(f'{BASE}/me').json()['player']
        self.assertEqual(player['id'], Player.objects.get(user=user).pk)
        response = self.client.patch(
            f'{BASE}/me/player', {'nickname': 'x'}, content_type='application/json',
        )
        self.assertEqual(response.status_code, 200)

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

    def test_display_name_falls_back_to_first_name_then_username(self):
        other = self.make_player()
        response = self.client.get(f'{BASE}/players/{other.pk}')
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json()['displayName'], other.user.first_name)
        other.user.first_name = ''
        other.user.save()
        response = self.client.get(f'{BASE}/players/{other.pk}')
        self.assertEqual(response.json()['displayName'], other.user.username)

    def test_list_avatar_lookup_is_one_query(self):
        for _ in range(3):
            self.make_player()
        with CaptureQueriesContext(connection) as few:
            self.client.get(f'{BASE}/players')
        for _ in range(5):
            self.make_player()
        with CaptureQueriesContext(connection) as many:
            self.client.get(f'{BASE}/players')
        self.assertEqual(len(few), len(many))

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


CONFIG = {'start': 501, 'inRule': 'straight', 'outRule': 'double', 'legsToWin': 1, 'setsToWin': None}
# 141 = T20 T19 D12
CHECKOUT_141 = [{'segment': 20, 'multiplier': 3}, {'segment': 19, 'multiplier': 3}, {'segment': 12, 'multiplier': 2}]


class MatchApiTestCase(ApiTestCase):

    def setUp(self):
        super().setUp()
        self.other = self.make_player(nickname='Bee')

    def create(self, config=None, players=None, league_id=None, expect=201):
        body = {
            'mode': 'x01', 'config': {**CONFIG, **(config or {})},
            'playerIds': players or [self.player.pk, self.other.pk], 'leagueId': league_id,
        }
        response = self.client.post(f'{BASE}/matches', body, content_type='application/json')
        self.assertEqual(response.status_code, expect, response.content)
        return response.json()

    def turn(self, match, seat, *, total=None, darts=None, leg=None, expect=201, turn_id=None, client=None):  # noqa: PLR0913
        body = {
            'id': str(turn_id or uuid.uuid4()), 'seat': seat,
            'legIndex': len(match['legs']) - 1 if leg is None else leg,
        }
        if total is not None:
            body['total'] = total
        if darts is not None:
            body['darts'] = darts
        response = (client or self.client).post(
            f'{BASE}/matches/{match["id"]}/turns', body, content_type='application/json',
        )
        self.assertEqual(response.status_code, expect, response.content)
        return response.json()

    def play_leg(self, match, winner_seat=0, other_total=26):
        """Seat 0 or 1 wins a 501 leg in three turns (180, 180, 141); the loser scores ``other_total``."""
        starter = match['legs'][-1]['starterSeat']
        order = [starter, 1 - starter]
        win = winner_seat
        turns = 0
        while True:
            seat = order[turns % 2]
            if seat == win:
                count = sum(1 for _ in range(turns // 2))
                if count == 2:
                    return self.turn(match, seat, darts=CHECKOUT_141)
                match = self.turn(match, seat, total=180)
            else:
                match = self.turn(match, seat, total=other_total)
            turns += 1

    def get(self, match):
        return self.client.get(f'{BASE}/matches/{match["id"]}').json()


class MatchCreateTest(MatchApiTestCase):

    def test_quick_play(self):
        match = self.create()
        self.assertEqual(match['mode'], 'x01')
        self.assertEqual(match['status'], 'live')
        self.assertEqual(match['config'], CONFIG)
        self.assertIsNone(match['league'])
        self.assertIsNone(match['winnerPlayerId'])
        self.assertEqual([p['seat'] for p in match['players']], [0, 1])
        self.assertEqual(match['players'][0]['displayName'], 'Zed')
        self.assertEqual(match['players'][1]['playerId'], self.other.pk)
        self.assertEqual(len(match['legs']), 1)
        leg = match['legs'][0]
        self.assertEqual((leg['index'], leg['setNo'], leg['ord'], leg['starterSeat']), (0, None, 1, 0))
        self.assertEqual(leg['turns'], [])
        self.assertEqual(Match.objects.get().created_by, self.user)
        self.assertEqual(match['createdById'], self.user.pk)

    def test_league_match(self):
        league = League.objects.create(name='Pub')
        league.players.add(self.player, self.other)
        match = self.create(league_id=league.pk)
        self.assertEqual(match['league'], {'id': league.pk, 'name': 'Pub'})

    def test_league_requires_membership(self):
        league = League.objects.create(name='Pub')
        league.players.add(self.player)
        response = self.client.post(f'{BASE}/matches', {
            'mode': 'x01', 'config': CONFIG, 'playerIds': [self.player.pk, self.other.pk], 'leagueId': league.pk,
        }, content_type='application/json')
        self.assertEqual(response.status_code, 400)
        self.assertIn('detail', response.json())
        self.assertFalse(Match.objects.exists())

    def test_sets_start_in_set_one(self):
        match = self.create({'setsToWin': 2, 'legsToWin': 2})
        self.assertEqual(match['legs'][0]['setNo'], 1)

    def test_invalid_input(self):
        valid = [self.player.pk, self.other.pk]
        cases = [
            ('start too low', {'config': {**CONFIG, 'start': 100}}, 422),
            ('start too high', {'config': {**CONFIG, 'start': 1002}}, 422),
            ('bad out rule', {'config': {**CONFIG, 'outRule': 'triple'}}, 422),
            ('legs too many', {'config': {**CONFIG, 'legsToWin': 12}}, 422),
            ('sets too many', {'config': {**CONFIG, 'setsToWin': 8}}, 422),
            ('bad mode', {'mode': 'bowling'}, 422),
            ('rules of another game', {'mode': 'cricket'}, 400),
            ('no players', {'playerIds': []}, 422),
            ('nine players', {'playerIds': list(range(1, 10))}, 422),
            ('duplicate players', {'playerIds': [self.player.pk, self.player.pk]}, 400),
            ('unknown player', {'playerIds': [self.player.pk, 99999]}, 400),
            ('unknown league', {'leagueId': 99999}, 400),
        ]
        for name, change, expected in cases:
            with self.subTest(name):
                body = {'mode': 'x01', 'config': CONFIG, 'playerIds': valid, 'leagueId': None, **change}
                response = self.client.post(f'{BASE}/matches', body, content_type='application/json')
                self.assertEqual(response.status_code, expected)
        self.assertFalse(Match.objects.exists())

    def test_solo_match(self):
        match = self.create(players=[self.player.pk])
        self.assertEqual(len(match['players']), 1)


class MatchTurnTest(MatchApiTestCase):

    def test_full_leg_with_checkout_opens_next_leg(self):
        match = self.create({'legsToWin': 2})
        match = self.turn(match, 0, total=180)
        self.assertEqual(match['legs'][0]['turns'][0]['remainingAfter'], 321)
        match = self.turn(match, 1, total=60)
        match = self.turn(match, 0, total=180)
        match = self.turn(match, 1, total=60)
        match = self.turn(match, 0, darts=CHECKOUT_141)
        self.assertEqual(match['status'], 'live')
        first, second = match['legs']
        self.assertEqual(first['winnerSeat'], 0)
        last = first['turns'][-1]
        self.assertEqual(
            (last['isCheckout'], last['remainingAfter'], last['dartsUsed'], last['total']), (True, 0, 3, 141),
        )
        self.assertEqual(last['darts'], CHECKOUT_141)
        self.assertEqual((second['index'], second['ord'], second['starterSeat'], second['turns']), (1, 2, 1, []))
        self.assertEqual([p['legsWon'] for p in match['players']], [1, 0])
        leg = Leg.objects.get(pk=first['id'])
        self.assertEqual(leg.darts_total, 5 * 3)
        self.assertIsNotNone(leg.ended_at)
        self.assertEqual(leg.winner, self.player)

    def test_match_finish(self):
        match = self.create()
        match = self.play_leg(match, winner_seat=0)
        self.assertEqual(match['status'], 'done')
        self.assertEqual(match['winnerPlayerId'], self.player.pk)
        self.assertIsNotNone(match['finishedAt'])
        self.assertEqual(len(match['legs']), 1)
        self.turn(match, 1, total=10, expect=409)

    def test_sets(self):
        match = self.create({'legsToWin': 2, 'setsToWin': 2})
        match = self.play_leg(match, 0)
        self.assertEqual([(leg['setNo'], leg['ord']) for leg in match['legs']], [(1, 1), (1, 2)])
        self.assertEqual([p['legsWon'] for p in match['players']], [1, 0])
        match = self.play_leg(match, 0)  # seat 0 takes set 1
        self.assertEqual([(leg['setNo'], leg['ord']) for leg in match['legs']], [(1, 1), (1, 2), (2, 1)])
        self.assertEqual([(p['legsWon'], p['setsWon']) for p in match['players']], [(0, 1), (0, 0)])
        self.assertEqual([leg['starterSeat'] for leg in match['legs']], [0, 1, 0])
        match = self.play_leg(match, 1)
        match = self.play_leg(match, 0)
        match = self.play_leg(match, 0)  # seat 0 takes set 2: match over
        self.assertEqual(match['status'], 'done')
        self.assertEqual(match['winnerPlayerId'], self.player.pk)
        self.assertEqual([p['setsWon'] for p in match['players']], [2, 0])

    def test_bust_keeps_remaining(self):
        match = self.create()
        match = self.turn(match, 0, total=180)
        match = self.turn(match, 1, total=100)
        match = self.turn(match, 0, total=180)
        match = self.turn(match, 1, total=100)
        match = self.turn(match, 0, total=180)  # 141 left, 180 busts
        bust = match['legs'][0]['turns'][-1]
        self.assertEqual((bust['isBust'], bust['remainingAfter'], bust['total']), (True, 141, 0))
        match = self.turn(match, 1, total=100)
        match = self.turn(match, 0, total=100)
        self.assertEqual(match['legs'][0]['turns'][-1]['remainingAfter'], 41)

    def test_darts_at_double(self):
        # (start, out rule, darts, expected darts at a double)
        cases = [
            ('first dart on 32, second on 16, third finishes', 'double', 32, ['D16'], 1),
            ('miss then double', 'double', 40, ['0', 'D20'], 2),
            ('bull finish from 50', 'double', 50, ['DB'], 1),
            ('nothing finishable on 100', 'double', 100, ['20', '20', '20'], 0),
            ('leaves 40 then misses twice', 'double', 80, ['T20', '0', '0'], 2),
            ('master out treble finish', 'master', 60, ['T20'], 1),
            ('straight out has none', 'straight', 32, ['D16'], None),
        ]
        parse = {'0': (0, 0), 'DB': (25, 2)}
        for name, out_rule, left, spec, expected in cases:
            with self.subTest(name):
                start = 501
                match = self.create({'outRule': out_rule})
                # get seat 0 to `left` with a total turn scored via two phases
                to_score = start - left
                match = self.score_down(match, to_score)
                darts = []
                for s in spec:
                    if s in parse:
                        seg, mult = parse[s]
                    elif s[0] == 'D':
                        seg, mult = int(s[1:]), 2
                    elif s[0] == 'T':
                        seg, mult = int(s[1:]), 3
                    else:
                        seg, mult = int(s), 1
                    darts.append({'segment': seg, 'multiplier': mult})
                match = self.turn(match, 0, darts=darts)
                turn = [t for t in match['legs'][0]['turns'] if t['seat'] == 0][-1]
                stored = Turn.objects.get(pk=turn['id'])
                self.assertEqual(stored.darts_at_double, expected)
                self.assertEqual(stored.darts_used, len(darts))
                self.assertEqual(Dart.objects.filter(turn=stored).count(), len(darts))

    def score_down(self, match, amount):
        """Bring seat 0 down by ``amount`` using total turns (seat 1 scores 0 in between)."""
        while amount:
            step = min(amount, 180)
            while step in (163, 166, 169, 172, 173, 175, 176, 178, 179) or (amount - step in (1,)):
                step -= 1
            match = self.turn(match, 0, total=step)
            amount -= step
            if amount:
                match = self.turn(match, 1, total=0)
        return self.turn(match, 1, total=0)

    def test_total_entry_has_no_darts_at_double(self):
        match = self.create()
        match = self.turn(match, 0, total=60)
        turn = Turn.objects.get(pk=match['legs'][0]['turns'][0]['id'])
        self.assertIsNone(turn.darts_at_double)
        self.assertEqual(match['legs'][0]['turns'][0]['darts'], [])

    def test_idempotent_retry(self):
        match = self.create()
        turn_id = uuid.uuid4()
        self.turn(match, 0, total=60, turn_id=turn_id)
        again = self.turn(match, 0, total=60, turn_id=turn_id, expect=200)
        self.assertEqual(len(again['legs'][0]['turns']), 1)
        self.assertEqual(Turn.objects.count(), 1)
        # A retry after the match moved on is still a plain 200.
        self.turn(again, 1, total=30)
        again = self.turn(again, 0, total=60, turn_id=turn_id, expect=200)
        self.assertEqual(len(again['legs'][0]['turns']), 2)

    def test_conflicts_carry_the_match(self):
        match = self.create()
        cases = [
            ('wrong seat', {'seat': 1, 'total': 60}),
            ('wrong leg', {'seat': 0, 'total': 60, 'leg': 3}),
        ]
        for name, kwargs in cases:
            with self.subTest(name):
                body = self.turn(match, kwargs['seat'], total=kwargs['total'], leg=kwargs.get('leg'), expect=409)
                self.assertIn('detail', body)
                self.assertEqual(body['match']['id'], match['id'])
        self.assertFalse(Turn.objects.exists())

    def test_conflict_on_finished_and_aborted_match(self):
        done = self.play_leg(self.create(), 0)
        self.assertEqual(self.turn(done, 0, total=10, expect=409)['match']['status'], 'done')
        live = self.create()
        self.client.post(f'{BASE}/matches/{live["id"]}/abort')
        self.assertEqual(self.turn(live, 0, total=10, expect=409)['match']['status'], 'aborted')

    def test_turn_id_of_other_match_conflicts(self):
        first, second = self.create(), self.create()
        turn_id = uuid.uuid4()
        self.turn(first, 0, total=60, turn_id=turn_id)
        self.turn(second, 0, total=60, turn_id=turn_id, expect=409)

    def test_invalid_turns(self):
        match = self.create()
        d = {'segment': 20, 'multiplier': 3}
        cases = [
            ('both', {'total': 60, 'darts': [d]}),
            ('neither', {}),
            ('impossible total', {'total': 179}),
            ('total too big', {'total': 181}),
            ('negative total', {'total': -1}),
            ('bad dart', {'darts': [{'segment': 21, 'multiplier': 1}]}),
            ('treble bull', {'darts': [{'segment': 25, 'multiplier': 3}]}),
        ]
        for name, body in cases:
            with self.subTest(name):
                response = self.client.post(
                    f'{BASE}/matches/{match["id"]}/turns',
                    {'id': str(uuid.uuid4()), 'legIndex': 0, 'seat': 0, **body}, content_type='application/json',
                )
                self.assertEqual(response.status_code, 422, response.content)
                self.assertIsInstance(response.json()['detail'], str)
        too_many = self.client.post(
            f'{BASE}/matches/{match["id"]}/turns',
            {'id': str(uuid.uuid4()), 'legIndex': 0, 'seat': 0, 'darts': [d] * 4}, content_type='application/json',
        )
        self.assertEqual(too_many.status_code, 422)
        self.assertFalse(Turn.objects.exists())

    def test_unknown_match(self):
        for method, path in [
            ('post', '/matches/99999/turns'), ('delete', '/matches/99999/turns/last'),
            ('post', '/matches/99999/abort'), ('get', '/matches/99999'),
        ]:
            with self.subTest(path):
                body = {'id': str(uuid.uuid4()), 'legIndex': 0, 'seat': 0, 'total': 1}
                kwargs = {'data': body} if path.endswith('turns') else {}
                response = getattr(self.client, method)(f'{BASE}{path}', content_type='application/json', **kwargs)
                self.assertEqual(response.status_code, 404)


class MatchUndoAbortTest(MatchApiTestCase):

    def snapshot(self, match_id):
        match = Match.objects.get(pk=match_id)
        return (
            (match.status, match.winner_id, match.finished_at),
            list(MatchPlayer.objects.filter(match=match).values_list('seat', 'legs_won', 'sets_won')),
            list(Leg.objects.filter(match=match).values_list(
                'pk', 'set_no', 'ord', 'winner_id', 'ended_at', 'darts_total',
            )),
            list(Turn.objects.filter(leg__match=match).values_list('pk', flat=True)),
        )

    def undo(self, match, expect=200):
        response = self.client.delete(f'{BASE}/matches/{match["id"]}/turns/last')
        self.assertEqual(response.status_code, expect, response.content)
        return response.json()

    def test_undo_within_leg(self):
        match = self.create()
        match = self.turn(match, 0, total=60)
        before = self.snapshot(match['id'])
        match = self.turn(match, 1, total=45)
        match = self.undo(match)
        self.assertEqual(len(match['legs'][0]['turns']), 1)
        self.assertEqual(self.snapshot(match['id']), before)

    def test_undo_nothing(self):
        match = self.create()
        body = self.undo(match, expect=409)
        self.assertEqual(body['match']['id'], match['id'])

    def test_undo_winning_turn_reopens_match(self):
        match = self.create()
        match = self.play_leg(match, 0)
        self.assertEqual(match['status'], 'done')
        match = self.undo(match)
        self.assertEqual(match['status'], 'live')
        self.assertIsNone(match['winnerPlayerId'])
        self.assertIsNone(match['finishedAt'])
        self.assertIsNone(match['legs'][0]['winnerSeat'])
        self.assertEqual(Leg.objects.get().darts_total, 5 * 3 - 3)
        match = self.turn(match, 0, darts=CHECKOUT_141)
        self.assertEqual(match['status'], 'done')

    def test_undo_across_leg_boundary_restores_everything(self):
        match = self.create({'legsToWin': 2, 'setsToWin': 2})
        match = self.play_leg(match, 0)
        before_checkout = None
        # replay: snapshot just before the checkout of a fresh leg
        match = self.turn(match, 1, total=100)
        match = self.turn(match, 0, total=180)
        match = self.turn(match, 1, total=100)
        match = self.turn(match, 0, total=180)
        match = self.turn(match, 1, total=100)
        before_checkout = self.snapshot(match['id'])
        match = self.turn(match, 0, darts=CHECKOUT_141)
        self.assertEqual(len(match['legs']), 3)
        self.assertEqual(match['legs'][2]['setNo'], 2)
        match = self.undo(match)
        self.assertEqual(len(match['legs']), 2)
        self.assertEqual(self.snapshot(match['id']), before_checkout)
        self.assertEqual([p['legsWon'] for p in match['players']], [1, 0])
        self.assertEqual([p['setsWon'] for p in match['players']], [0, 0])

    def test_undo_until_empty(self):
        match = self.create({'legsToWin': 2})
        initial = self.snapshot(match['id'])
        match = self.play_leg(match, 0)
        turns = Turn.objects.count()
        for _ in range(turns):
            match = self.undo(match)
        self.assertEqual(self.snapshot(match['id']), initial)
        self.undo(match, expect=409)

    def test_abort(self):
        match = self.create()
        response = self.client.post(f'{BASE}/matches/{match["id"]}/abort')
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json()['status'], 'aborted')
        self.assertIsNotNone(response.json()['finishedAt'])
        self.assertEqual(self.client.post(f'{BASE}/matches/{match["id"]}/abort').status_code, 409)
        self.undo(match, expect=409)

    def test_abort_finished_match(self):
        match = self.play_leg(self.create(), 0)
        response = self.client.post(f'{BASE}/matches/{match["id"]}/abort')
        self.assertEqual(response.status_code, 409)
        self.assertEqual(response.json()['match']['status'], 'done')


class MatchReadTest(MatchApiTestCase):

    def test_detail_query_count_is_constant(self):
        small = self.turn(self.create({'legsToWin': 3}), 0, total=60)
        with CaptureQueriesContext(connection) as short:
            self.client.get(f'{BASE}/matches/{small["id"]}')
        big = self.create({'legsToWin': 3})
        big = self.play_leg(big, 0)
        big = self.play_leg(big, 1)
        self.assertGreater(Turn.objects.count(), 8)
        with CaptureQueriesContext(connection) as long:
            response = self.client.get(f'{BASE}/matches/{big["id"]}')
        self.assertEqual(len(response.json()['legs']), 3)
        self.assertEqual(len(short), len(long))

    def test_list_query_count_is_constant(self):
        self.create()
        with CaptureQueriesContext(connection) as few:
            self.client.get(f'{BASE}/matches')
        third = self.make_player()
        for _ in range(4):
            self.create(players=[self.player.pk, self.other.pk, third.pk])
        with CaptureQueriesContext(connection) as many:
            response = self.client.get(f'{BASE}/matches')
        self.assertEqual(len(response.json()), 5)
        self.assertEqual(len(few), len(many))

    def test_list_summary_has_no_legs(self):
        self.create()
        body = self.client.get(f'{BASE}/matches').json()
        self.assertNotIn('legs', body[0])

    def test_list_filters_and_ordering(self):
        league = League.objects.create(name='Pub')
        league.players.add(self.player, self.other)
        third = self.make_player()
        a = self.create(league_id=league.pk)
        b = self.create(players=[self.player.pk, third.pk])
        c = self.create(players=[self.other.pk, third.pk])
        self.client.post(f'{BASE}/matches/{b["id"]}/abort')
        now = timezone.now()
        for offset, match in enumerate([a, b, c]):
            Match.objects.filter(pk=match['id']).update(created_at=now - timedelta(hours=3 - offset))

        def ids(**params):
            response = self.client.get(f'{BASE}/matches', params)
            self.assertEqual(response.status_code, 200)
            return [m['id'] for m in response.json()]

        cases = [
            ('all newest first', {}, [c['id'], b['id'], a['id']]),
            ('status', {'status': 'aborted'}, [b['id']]),
            ('live', {'status': 'live'}, [c['id'], a['id']]),
            ('player', {'playerId': self.player.pk}, [b['id'], a['id']]),
            ('league', {'leagueId': league.pk}, [a['id']]),
            ('limit', {'limit': 2}, [c['id'], b['id']]),
            ('before', {'before': (now - timedelta(hours=1, minutes=30)).isoformat()}, [b['id'], a['id']]),
            ('combined', {'playerId': third.pk, 'status': 'live'}, [c['id']]),
        ]
        for name, params, expected in cases:
            with self.subTest(name):
                self.assertEqual(ids(**params), expected)

    def test_list_rejects_bad_status(self):
        self.assertEqual(self.client.get(f'{BASE}/matches', {'status': 'nope'}).status_code, 422)


class MatchPermissionTest(MatchApiTestCase):

    def test_anonymous_gets_401(self):
        match = self.create()
        anon = Client()
        mid = match['id']
        body = {'id': str(uuid.uuid4()), 'legIndex': 0, 'seat': 0, 'total': 10}
        create_body = {'mode': 'x01', 'config': CONFIG, 'playerIds': [self.player.pk]}
        checks = [
            anon.get(f'{BASE}/matches'),
            anon.get(f'{BASE}/matches/{mid}'),
            anon.post(f'{BASE}/matches', create_body, content_type='application/json'),
            anon.post(f'{BASE}/matches/{mid}/turns', body, content_type='application/json'),
            anon.delete(f'{BASE}/matches/{mid}/turns/last'),
            anon.post(f'{BASE}/matches/{mid}/abort'),
        ]
        for response in checks:
            self.assertEqual(response.status_code, 401)

    def test_csrf_enforced_on_writes(self):
        client = Client(enforce_csrf_checks=True)
        client.force_login(self.user)
        token = client.get(f'{BASE}/auth/csrf').json()['csrfToken']
        match = self.create()
        mid = match['id']
        body = {'id': str(uuid.uuid4()), 'legIndex': 0, 'seat': 0, 'total': 10}
        create_body = {'mode': 'x01', 'config': CONFIG, 'playerIds': [self.player.pk]}
        writes = [
            ('post', f'{BASE}/matches', create_body),
            ('post', f'{BASE}/matches/{mid}/turns', body),
            ('delete', f'{BASE}/matches/{mid}/turns/last', None),
            ('post', f'{BASE}/matches/{mid}/abort', None),
        ]
        for method, url, data in writes:
            with self.subTest(url=url, method=method):
                kwargs = {'content_type': 'application/json'}
                if data is not None:
                    kwargs['data'] = data
                self.assertEqual(getattr(client, method)(url, **kwargs).status_code, 403)
        ok = client.post(f'{BASE}/matches/{mid}/turns', body, content_type='application/json', HTTP_X_CSRFTOKEN=token)
        self.assertEqual(ok.status_code, 201)


class DisplayNameTest(ApiTestCase):

    def test_match_players_use_first_name_before_username(self):
        other = self.make_player()
        other.user.first_name = ''
        other.user.save()
        response = self.client.post(f'{BASE}/matches', {
            'mode': 'x01', 'config': CONFIG, 'playerIds': [self.player.pk, other.pk],
        }, content_type='application/json')
        names = [p['displayName'] for p in response.json()['players']]
        self.assertEqual(names, ['Zed', other.user.username])
        other.user.first_name = 'Olli'
        other.user.save()
        names = [p['displayName'] for p in self.client.get(f'{BASE}/matches/{response.json()["id"]}').json()['players']]
        self.assertEqual(names, ['Zed', 'Olli'])


class StatsApiTest(ApiTestCase):

    def setUp(self):
        super().setUp()
        self.other = self.make_player(nickname='Bee')
        self.third = self.make_player(nickname='Cee')

    def play(self, count=1, players=None, **kwargs):
        players = players or [self.player, self.other]
        return [quick_match(players, WIN_501_SEAT0, **kwargs) for _ in range(count)]

    def get(self, path, expect=200, **params):
        response = self.client.get(f'{BASE}{path}', params)
        self.assertEqual(response.status_code, expect, response.content)
        return response.json()

    def test_player_stats(self):
        matches = self.play(2)
        data = self.get(f'/stats/players/{self.player.pk}')
        self.assertEqual({k: data[k] for k in (
            'playerId', 'matchesPlayed', 'matchesWon', 'legsPlayed', 'legsWon', 'avg', 'first9Avg', 'checkoutPct',
            'highestCheckout', 'bestLeg', 'count180', 'count140', 'count100', 'highestTurn', 'busts', 'darts',
            'scoreOnlyLegs',
        )}, {
            'playerId': self.player.pk, 'matchesPlayed': 2, 'matchesWon': 2, 'legsPlayed': 2, 'legsWon': 2,
            'avg': 167.0, 'first9Avg': 167.0, 'checkoutPct': 100.0, 'highestCheckout': 141, 'bestLeg': 9,
            'count180': 4, 'count140': 6, 'count100': 6, 'highestTurn': 180, 'busts': 0, 'darts': 18,
            'scoreOnlyLegs': 0,
        })
        self.assertEqual([r['matchId'] for r in data['recent']], [m.pk for m in reversed(matches)])
        first = data['recent'][0]
        self.assertEqual(
            (first['avg'], first['won'], first['legsWon'], first['opponentIds'], first['scoreOnly']),
            (167.0, True, 1, [self.other.pk], False),
        )
        self.assertIn('playedAt', first)
        loser = self.get(f'/stats/players/{self.other.pk}')
        self.assertEqual((loser['matchesWon'], loser['checkoutPct'], loser['bestLeg']), (0, None, None))

    def test_filters(self):
        old, new = self.play(2)
        now = timezone.now()
        move_to(old, now - timedelta(days=100))
        move_to(new, now - timedelta(days=2))
        path = f'/stats/players/{self.player.pk}'
        self.assertEqual(self.get(path, **{'from': (now - timedelta(days=30)).isoformat()})['matchesPlayed'], 1)
        self.assertEqual(self.get(path, to=(now - timedelta(days=30)).isoformat())['matchesPlayed'], 1)
        league = League.objects.create(name='Pub')
        league.players.add(self.player, self.other)
        self.play(league_id=league.pk)
        self.assertEqual(self.get(path, leagueId=league.pk)['matchesPlayed'], 1)
        self.assertEqual(self.get(path)['matchesPlayed'], 3)
        self.get(path, expect=422, leagueId='x')

    def test_field_hits(self):
        def hits(**params):
            return [(h['segment'], h['multiplier'], h['n']) for h in self.get(path, **params)]
        path = f'/stats/players/{self.player.pk}/hits'
        self.assertEqual(hits(), [])
        # Totals have no darts, so only the checkout counts; a live match does not count yet.
        old = self.play()[0]
        quick_match([self.player, self.other], [(0, [(20, 1), (0, 0), (0, 0)])])
        self.assertEqual(hits(), [(20, 3, 1), (19, 3, 1), (12, 2, 1)])
        self.assertEqual(self.get(f'/stats/players/{self.other.pk}/hits'), [])
        now = timezone.now()
        move_to(old, now - timedelta(days=100))
        league = League.objects.create(name='Pub')
        league.players.add(self.player, self.other)
        quick_match(
            [self.player, self.other],
            [(0, [(20, 3), (20, 3), (0, 0)]), (1, 45)], league_id=league.pk,
        )
        self.assertEqual(hits(leagueId=league.pk), [])
        self.play(league_id=league.pk)
        self.assertEqual(hits(leagueId=league.pk), [(20, 3, 1), (19, 3, 1), (12, 2, 1)])
        self.assertEqual(hits()[0], (20, 3, 2))
        self.assertEqual(hits(to=(now - timedelta(days=30)).isoformat())[0], (20, 3, 1))
        self.get('/stats/players/999999/hits', expect=404)

    def test_player_stats_errors(self):
        self.get('/stats/players/999999', expect=404)
        self.get('/stats/players/999999/trend', expect=404)
        self.client.logout()
        self.get(f'/stats/players/{self.player.pk}', expect=401)
        self.get(f'/stats/players/{self.player.pk}/trend', expect=401)
        self.get(f'/stats/head-to-head?a={self.player.pk}&b={self.other.pk}', expect=401)

    def test_trend(self):
        matches = self.play(3)
        now = timezone.now().replace(hour=12)
        for i, match in enumerate(matches):
            move_to(match, now - timedelta(days=60 * (2 - i)))
        path = f'/stats/players/{self.player.pk}/trend'
        points = self.get(path)
        self.assertEqual([(p['value'], p['n']) for p in points], [(167.0, 1)] * 3)
        self.assertEqual(sorted(p['t'] for p in points), [p['t'] for p in points])
        self.assertEqual(len(self.get(path, bucket='month')), 3)
        self.assertEqual(sum(p['n'] for p in self.get(path, bucket='week')), 3)
        self.assertEqual(self.get(path, metric='checkoutPct')[0]['value'], 100.0)
        self.assertEqual(self.get(path, metric='first9')[0]['value'], 167.0)
        self.assertEqual(self.get(f'/stats/players/{self.other.pk}/trend', metric='checkoutPct'), [])
        self.assertEqual(self.get(f'/stats/players/{self.third.pk}/trend'), [])
        self.get(path, expect=422, metric='median')
        self.get(path, expect=422, bucket='year')

    def test_head_to_head(self):
        self.play(2)
        quick_match([self.other, self.player], WIN_501_SEAT0)
        self.play(players=[self.player, self.third])
        data = self.get('/stats/head-to-head', a=self.player.pk, b=self.other.pk)
        self.assertEqual(data['matches'], 3)
        self.assertEqual(
            (data['a']['playerId'], data['a']['matchesWon'], data['a']['legsWon']), (self.player.pk, 2, 2),
        )
        self.assertEqual((data['b']['matchesWon'], data['b']['legsWon']), (1, 1))
        self.assertEqual(data['b']['avg'], round(3 * (105 + 105 + 501) / 21, 2))
        self.assertEqual(self.get('/stats/head-to-head', a=self.third.pk, b=self.other.pk)['matches'], 0)
        self.get('/stats/head-to-head', expect=422)
        self.assertEqual(
            self.get('/stats/head-to-head', expect=400, a=self.player.pk, b=self.player.pk),
            {'detail': 'Pick two different players.'},
        )
        self.get('/stats/head-to-head', expect=404, a=self.player.pk, b=999999)

    def count_queries(self, path, **params):
        with CaptureQueriesContext(connection) as ctx:
            self.get(path, **params)
        return len(ctx)

    def test_query_counts_do_not_grow_with_the_data(self):
        endpoints = [
            (f'/stats/players/{self.player.pk}', {}),
            (f'/stats/players/{self.player.pk}/trend', {'bucket': 'match'}),
            (f'/stats/players/{self.player.pk}/hits', {}),
            (f'/stats/players/{self.player.pk}/trend', {'bucket': 'week', 'metric': 'first9'}),
            ('/stats/head-to-head', {'a': self.player.pk, 'b': self.other.pk}),
        ]
        self.play(2)
        before = [self.count_queries(path, **params) for path, params in endpoints]
        self.play(8, players=[self.player, self.third])
        self.play(8)
        after = [self.count_queries(path, **params) for path, params in endpoints]
        self.assertEqual(before, after)
        self.assertLessEqual(max(after), 8)
