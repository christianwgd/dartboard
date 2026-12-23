import uuid
from datetime import timedelta

from django.test import Client
from django.utils import timezone

from api.tests import BASE, CHECKOUT_141, CONFIG, MatchApiTestCase
from games.models import Match, WatchLink

T20 = {'segment': 20, 'multiplier': 3}


class WatchTest(MatchApiTestCase):

    def setUp(self):
        super().setUp()
        self.match = self.create()
        self.anon = Client()

    def link_url(self, match=None):
        return f'{BASE}/matches/{(match or self.match)["id"]}/watch-link'

    def share(self, match=None, client=None):
        response = (client or self.client).post(self.link_url(match))
        self.assertEqual(response.status_code, 200, response.content)
        return response.json()['token']

    def watch(self, token, since='', expect=200):
        response = self.anon.get(f'{BASE}/watch/{token}', {'since': since})
        self.assertEqual(response.status_code, expect, response.content)
        return response.json() if response.content else None

    def throw(self, number, *darts, expect=204, client=None):
        response = (client or self.client).put(
            f'{self.link_url()}/darts', {'turnNumber': number, 'darts': list(darts)}, content_type='application/json',
        )
        self.assertEqual(response.status_code, expect, response.content)

    def test_off_until_shared(self):
        self.assertEqual(self.client.get(self.link_url()).json(), {'token': None})
        self.assertFalse(WatchLink.objects.exists())

    def test_anyone_with_the_link_can_watch(self):
        token = self.share()
        self.assertGreaterEqual(len(token), 32)
        seen = self.watch(token)
        self.assertEqual(seen['match']['id'], self.match['id'])
        self.assertIsNone(seen['match']['createdById'])
        self.assertEqual(seen['darts'], [])
        self.assertEqual(self.anon.get(f'{BASE}/watch/{token}')['Cache-Control'], 'no-store')

    def test_sharing_twice_keeps_the_link(self):
        self.assertEqual(self.share(), self.share())

    def test_the_link_only_reads(self):
        token = self.share()
        for method in ('post', 'put', 'patch', 'delete'):
            self.assertEqual(getattr(self.anon, method)(f'{BASE}/watch/{token}').status_code, 405)
        mid = self.match['id']
        body = {'id': str(uuid.uuid4()), 'legIndex': 0, 'seat': 0, 'total': 10}
        self.assertEqual(
            self.anon.post(f'{BASE}/matches/{mid}/turns', body, content_type='application/json').status_code, 401)
        self.assertEqual(self.anon.get(f'{BASE}/matches/{mid}').status_code, 401)
        for response in (self.anon.get(self.link_url()), self.anon.post(self.link_url()),
                         self.anon.delete(self.link_url())):
            self.assertEqual(response.status_code, 401)
        self.throw(0, T20, expect=401, client=self.anon)

    def test_unknown_token(self):
        self.share()
        self.watch('nope', expect=404)

    def test_stopping_ends_the_link_for_good(self):
        old = self.share()
        self.assertEqual(self.client.delete(self.link_url()).status_code, 204)
        self.watch(old, expect=404)
        self.assertNotEqual(self.share(), old)
        self.watch(old, expect=404)

    def test_only_the_people_of_the_match_share_it(self):
        stranger, player = Client(), Client()
        stranger.force_login(self.make_player().user)
        player.force_login(self.other.user)
        self.assertEqual(stranger.post(self.link_url()).status_code, 403)
        token = self.share(client=player)
        for response in (stranger.get(self.link_url()), stranger.delete(self.link_url())):
            self.assertEqual(response.status_code, 403)
        self.throw(0, T20, expect=403, client=stranger)
        self.watch(token)

    def test_writes_need_the_csrf_token(self):
        client = Client(enforce_csrf_checks=True)
        client.force_login(self.user)
        self.assertEqual(client.post(self.link_url()).status_code, 403)
        self.assertEqual(client.delete(self.link_url()).status_code, 403)

    def test_version_changes_with_everything_a_watcher_sees(self):
        token = self.share()
        versions = [self.watch(token)['version']]

        def changed():
            new = self.watch(token, since=versions[-1])
            self.assertNotEqual(new['version'], versions[-1])
            versions.append(new['version'])
            self.watch(token, since=new['version'], expect=204)
            return new

        self.throw(0, T20)
        self.assertEqual(changed()['darts'], [T20])
        self.throw(0, T20, T20)
        changed()
        self.turn(self.match, 0, darts=[T20, T20, T20])
        seen = changed()
        self.assertEqual(seen['darts'], [])  # they belong to the turn that is now recorded
        self.assertEqual(seen['match']['legs'][0]['turns'][0]['total'], 180)
        self.client.delete(f'{BASE}/matches/{self.match["id"]}/turns/last')
        self.throw(0, T20)
        changed()
        self.client.post(f'{BASE}/matches/{self.match["id"]}/abort')
        self.assertEqual(changed()['match']['status'], 'aborted')

    def test_an_unchanged_match_is_cheap_to_poll(self):
        token = self.share()
        version = self.watch(token)['version']
        with self.assertNumQueries(2):
            self.watch(token, since=version, expect=204)

    def test_darts_ahead_of_their_turn_stay_hidden(self):
        token = self.share()
        self.throw(1, T20)  # the turn before them has not arrived yet
        self.assertEqual(self.watch(token)['darts'], [])
        self.turn(self.match, 0, total=60)
        self.assertEqual(self.watch(token)['darts'], [T20])

    def test_impossible_darts_are_refused(self):
        self.share()
        self.throw(0, {'segment': 25, 'multiplier': 3}, expect=422)
        self.throw(0, {'segment': 99, 'multiplier': 1}, expect=422)
        self.throw(0, T20, T20, T20, T20, expect=422)
        self.assertEqual(WatchLink.objects.get().darts, [])

    def test_ends_a_day_after_the_match_and_after_a_week(self):
        token = self.share()
        self.client.post(f'{BASE}/matches/{self.match["id"]}/abort')
        self.watch(token)
        matches = Match.objects.filter(pk=self.match['id'])
        matches.update(finished_at=timezone.now() - timedelta(hours=25))
        self.watch(token, expect=404)
        self.assertEqual(self.client.get(self.link_url()).json(), {'token': None})
        matches.update(finished_at=None, status='live')
        WatchLink.objects.update(created_at=timezone.now() - timedelta(days=8))
        self.watch(token, expect=404)
        self.assertNotEqual(self.share(), token)

    def rematch(self, client=None, expect=201):
        response = (client or self.client).post(f'{BASE}/matches', {
            'mode': 'x01', 'config': CONFIG, 'playerIds': [self.player.pk, self.other.pk],
            'rematchOf': self.match['id'],
        }, content_type='application/json')
        self.assertEqual(response.status_code, expect, response.content)
        return response.json()

    def finish(self):
        Match.objects.filter(pk=self.match['id']).update(status='done', finished_at=timezone.now())

    def test_the_link_follows_a_rematch(self):
        token = self.share()
        self.finish()
        new = self.rematch()
        self.assertEqual(self.watch(token)['match']['id'], new['id'])
        self.assertEqual(self.client.get(self.link_url()).json(), {'token': None})
        self.assertEqual(self.client.get(self.link_url(new)).json(), {'token': token})

    def test_the_link_follows_a_rematch_with_another_starter(self):
        token = self.share()
        self.finish()
        response = self.client.post(f'{BASE}/matches', {
            'mode': 'x01', 'config': CONFIG, 'playerIds': [self.other.pk, self.player.pk],
            'rematchOf': self.match['id'],
        }, content_type='application/json')
        match = self.watch(token)['match']
        self.assertEqual(match['id'], response.json()['id'])
        self.assertEqual([p['playerId'] for p in match['players']], [self.other.pk, self.player.pk])

    def test_a_live_match_or_a_strangers_match_keeps_its_link(self):
        token = self.share()
        self.rematch()
        self.assertEqual(self.watch(token)['match']['id'], self.match['id'])
        self.finish()
        stranger = Client()
        stranger.force_login(self.make_player().user)
        self.rematch(client=stranger)
        self.assertEqual(self.watch(token)['match']['id'], self.match['id'])

    def test_rematch_without_a_link_or_of_an_unknown_match(self):
        self.finish()
        self.rematch()
        self.match['id'] = 999999
        self.rematch()
        self.assertFalse(WatchLink.objects.exists())

    def test_deleting_the_match_removes_the_link(self):
        token = self.share()
        self.client.delete(f'{BASE}/matches/{self.match["id"]}')
        self.watch(token, expect=404)

    def test_checkout_shows_in_the_watched_match(self):
        token = self.share()
        match = self.match
        for seat in (0, 1, 0, 1):
            match = self.turn(match, seat, total=180 if seat == 0 else 26)
        self.turn(match, 0, darts=CHECKOUT_141)
        self.assertEqual(self.watch(token)['match']['players'][0]['legsWon'], 1)
