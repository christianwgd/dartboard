import json
from pathlib import Path

import pytest
from django.test import SimpleTestCase

from games import cricket

VECTORS = json.loads((Path(__file__).resolve().parent.parent / 'shared' / 'cricket-vectors.json').read_text())


class CricketRulesTests(SimpleTestCase):

    def test_shared_games(self):
        for game in VECTORS['games']:
            with self.subTest(game['name']):
                results = cricket.play_leg(cricket.CricketConfig(game['scoring']), game['seats'], game['turns'])
                state = results[-1].state
                self.assertEqual([list(row) for row in state.marks], game['marks'])
                self.assertEqual(list(state.points), game['points'])
                self.assertEqual(state.winner, game['winner'])
                self.assertEqual([r.marks for r in results], game['counted'])
                if 'scored' in game:
                    self.assertEqual([r.points for r in results], game['scored'])

    def test_shared_errors(self):
        for game in VECTORS['errors']:
            with self.subTest(game['name']), pytest.raises(ValueError, match=r'.'):
                cricket.play_leg(cricket.CricketConfig(game['scoring']), game['seats'], game['turns'])

    def test_config(self):
        stored = {'scoring': 'cutthroat', 'legs_to_win': 3, 'sets_to_win': None, 'start': 501}
        self.assertEqual(cricket.CricketConfig.from_dict(stored), cricket.CricketConfig('cutthroat', 3))
        for bad in ({'scoring': 'x'}, {'legs_to_win': 0}, {'sets_to_win': 0}):
            with self.subTest(bad), pytest.raises(ValueError, match=r'scoring|must be at least 1'):
                cricket.CricketConfig(**bad)

    def test_seats(self):
        for seats in (0, 9):
            with self.subTest(seats), pytest.raises(ValueError, match='1 to 8 players'):
                cricket.new_leg(seats)
        with pytest.raises(ValueError, match='unknown seat'):
            cricket.apply_turn(cricket.new_leg(2), 2, cricket.CricketConfig(), [(20, 1)])
