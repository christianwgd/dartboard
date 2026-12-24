import json
from pathlib import Path

import pytest
from django.test import SimpleTestCase

from games import training
from games.doubles import aimed_double

VECTORS = json.loads((Path(__file__).resolve().parent.parent / 'shared' / 'training-vectors.json').read_text())


def play(game):
    drill = training.Drill(
        game['drill'], level=game.get('level'), finishes=tuple(game.get('finishes', ())),
        target=game.get('target'), ring=game.get('ring', 'any'),
    )
    return training.judge(drill, game['darts'])


class TrainingRulesTests(SimpleTestCase):

    def test_shared_games(self):
        for game in VECTORS['games']:
            with self.subTest(game['name']):
                self.assertEqual(play(game), (game['score'], game['hits']))

    def test_shared_errors(self):
        for game in VECTORS['errors']:
            with self.subTest(game['name']), pytest.raises(ValueError, match=r'.'):
                play(game)

    def test_variants(self):
        drills = [
            training.Drill('bobs27'), training.Drill('checkout', level='80', finishes=(50,) * 10),
            training.Drill('number', target=20), training.Drill('number', target=16, ring='double'),
        ]
        self.assertEqual([d.variant for d in drills], ['', '80', '20', 'D16'])

    def test_aimed_double(self):
        self.assertEqual([aimed_double(n) for n in (50, 40, 2, 42, 7, 0)], [25, 20, 1, None, None, None])
