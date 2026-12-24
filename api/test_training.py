import uuid

from django.utils import timezone

from api.test_cricket import CricketTestCase
from api.tests import BASE
from games.models import LegStat, Match, TrainingSession

MISS = {'segment': 0, 'multiplier': 0}
D16 = {'segment': 16, 'multiplier': 2}


class TrainingTest(CricketTestCase):

    def save(self, expect=200, session_id=None, **changes):
        body = {
            'playerId': self.player.pk, 'drill': 'number', 'target': 16, 'ring': 'double',
            'darts': [D16, MISS, MISS, MISS] * 25, 'finishedAt': '2026-01-02T10:00:00Z', **changes,
        }
        url = f'{BASE}/training/sessions/{session_id or uuid.uuid4()}'
        response = self.client.put(url, body, content_type='application/json')
        self.assertEqual(response.status_code, expect, response.content)
        return response.json()

    def read(self):
        return self.client.get(f'{BASE}/training/players/{self.player.pk}').json()

    def test_save_and_read(self):
        saved = self.save()
        self.assertEqual((saved['variant'], saved['score'], saved['hits'], saved['darts']), ('D16', 25, 25, 100))
        self.save(drill='bobs27', darts=[MISS] * 15, finishedAt='2026-01-03T10:00:00Z')
        self.assertEqual([s['drill'] for s in self.read()['sessions']], ['bobs27', 'number'])
        self.assertFalse(Match.objects.exists())
        self.assertFalse(LegStat.objects.exists())

    def test_sending_again_changes_nothing(self):
        key = uuid.uuid4()
        self.assertEqual(self.save(session_id=key), self.save(session_id=key))
        self.assertEqual(TrainingSession.objects.count(), 1)

    def test_refuses_what_is_not_finished(self):
        self.assertIn('finished', self.save(expect=400, darts=[MISS] * 99)['detail'])
        self.save(expect=400, target=21)
        self.save(expect=400, playerId=0)
        self.save(expect=422, drill='golf')
        self.assertFalse(TrainingSession.objects.exists())

    def test_the_future_counts_as_now(self):
        self.save(finishedAt='2100-01-01T00:00:00Z')
        self.assertLessEqual(TrainingSession.objects.get().finished_at, timezone.now())

    def test_who_may_change_it(self):
        key = self.save()['id']
        type(self.player.user).objects.update(is_staff=False)
        TrainingSession.objects.update(created_by=self.other.user, player=self.other)
        self.assertFalse(self.client.get(f'{BASE}/training/players/{self.other.pk}').json()['sessions'][0]['canDelete'])
        self.save(expect=403, session_id=key)
        url = f'{BASE}/training/sessions/{key}'
        self.assertEqual(self.client.delete(url).status_code, 403)
        TrainingSession.objects.update(player=self.player)
        self.assertEqual(self.client.delete(url).status_code, 204)
        self.assertEqual(self.client.delete(url).status_code, 204)

    def test_needs_an_account(self):
        self.client.logout()
        self.assertEqual(self.client.get(f'{BASE}/training/players/{self.player.pk}').status_code, 401)

    def test_doubles_of_matches(self):
        response = self.client.post(f'{BASE}/matches', {
            'mode': 'x01', 'playerIds': [self.player.pk],
            'config': {'start': 101, 'inRule': 'straight', 'outRule': 'double', 'legsToWin': 1, 'setsToWin': None},
        }, content_type='application/json')
        # 101 - 61 leaves 40; then 20, 10 and a bust at 10; back on 40, which D20 finishes at last.
        self.throw(response.json(), 'T20 1 -', '20 10 20', '- D20')
        self.assertEqual(self.read()['doubles'], [
            {'number': 5, 'darts': 1, 'hits': 0}, {'number': 10, 'darts': 1, 'hits': 0},
            {'number': 20, 'darts': 4, 'hits': 1},
        ])
