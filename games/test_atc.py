import json
from pathlib import Path

import pytest
from django.test import SimpleTestCase

from games import atc

VECTORS = json.loads((Path(__file__).resolve().parent.parent / 'shared' / 'atc-vectors.json').read_text())


def config(game):
    return atc.AtcConfig(game['advance'], bull=game['bull'])


class AtcRulesTests(SimpleTestCase):

    def test_shared_turns(self):
        for game in VECTORS['turns']:
            with self.subTest(game['name']):
                result = atc.apply_turn(game['left'], config(game), game['darts'])
                self.assertEqual(result, (game['after'], game['hits'], game['left'] - game['after']))

    def test_shared_errors(self):
        for game in VECTORS['errors']:
            with self.subTest(game['name']), pytest.raises(ValueError, match=r'.'):
                atc.apply_turn(game['left'], config(game), game['darts'])

    def test_target(self):
        full, short = atc.AtcConfig(), atc.AtcConfig(bull=False)
        self.assertEqual([atc.target(full, left) for left in (21, 2, 1, 0)], [1, 20, 25, None])
        self.assertEqual([atc.target(short, left) for left in (20, 1, 0)], [1, 20, None])

    def test_config(self):
        stored = {'advance': 'doubles', 'bull': False, 'legs_to_win': 3, 'sets_to_win': None, 'start': 501}
        self.assertEqual(atc.AtcConfig.from_dict(stored), atc.AtcConfig('doubles', bull=False, legs_to_win=3))
        for bad in ({'advance': 'x'}, {'legs_to_win': 0}, {'sets_to_win': 0}):
            with self.subTest(bad), pytest.raises(ValueError, match=r'advance|must be at least 1'):
                atc.AtcConfig(**bad)
