"""
Pure-Python Cricket rules. No Django imports, like ``games.x01``.

The same rules are implemented in TypeScript for the browser; both run the shared games in
``shared/cricket-vectors.json`` so they cannot drift apart.

The fields 15 to 20 and the bull are in play. A single is one mark, a double two, a treble three; three marks
close a field. Marks beyond that score the field's points for as long as another player has not closed it:

- ``standard``: the points are the thrower's, and the most points win.
- ``cutthroat``: everyone who has not closed the field gets them, and the fewest points win.
- ``none``: nobody scores; the first to close everything wins.

A player wins the leg with the dart that leaves every field closed and nobody better on points.
"""
from dataclasses import dataclass
from typing import NamedTuple

from games.x01 import MAX_DARTS, MAX_SEATS, leg_starter, match_state, validate_dart

__all__ = ['FIELDS', 'SCORING', 'CricketConfig', 'LegState', 'TurnResult', 'apply_turn', 'leg_starter', 'match_state',
           'new_leg', 'play_leg']

FIELDS = (20, 19, 18, 17, 16, 15, 25)
CLOSED = 3
SCORING = ('standard', 'cutthroat', 'none')


@dataclass(frozen=True)
class CricketConfig:
    scoring: str = 'standard'
    legs_to_win: int = 1
    sets_to_win: int | None = None

    def __post_init__(self):
        if self.scoring not in SCORING:
            msg = f'unknown scoring {self.scoring!r}'
            raise ValueError(msg)
        if self.legs_to_win < 1:
            msg = 'legs_to_win must be at least 1'
            raise ValueError(msg)
        if self.sets_to_win is not None and self.sets_to_win < 1:
            msg = 'sets_to_win must be at least 1'
            raise ValueError(msg)

    @classmethod
    def from_dict(cls, data):
        """Build a config from a JSON-style dict; missing keys use the defaults."""
        return cls(**{k: v for k, v in data.items() if k in cls.__dataclass_fields__})


class LegState(NamedTuple):
    marks: tuple  # per seat, the marks (0-3) on each of FIELDS
    points: tuple  # per seat
    winner: int | None


class TurnResult(NamedTuple):
    state: LegState
    marks: int  # marks that counted: they closed a field or scored
    points: int  # points the turn handed out, to the thrower or (cutthroat) to the others together


def new_leg(num_players):
    if not 1 <= num_players <= MAX_SEATS:
        msg = 'a match has 1 to 8 players'
        raise ValueError(msg)
    return LegState(((0,) * len(FIELDS),) * num_players, (0,) * num_players, None)


def _has_won(config, marks, points, seat):
    if min(marks[seat]) < CLOSED:
        return False
    if config.scoring == 'cutthroat':
        return points[seat] == min(points)
    return points[seat] == max(points)


def apply_turn(state, seat, config, darts):
    """Throw 1 to 3 darts for ``seat``. Raises ``ValueError`` for impossible input, also for darts after the win."""
    if state.winner is not None:
        msg = 'leg is already finished'
        raise ValueError(msg)
    if not 0 <= seat < len(state.points):
        msg = f'unknown seat {seat}'
        raise ValueError(msg)
    darts = [tuple(d) for d in darts]
    if not 1 <= len(darts) <= MAX_DARTS:
        msg = 'a turn has 1 to 3 darts'
        raise ValueError(msg)
    for dart in darts:
        validate_dart(dart)

    marks = [list(row) for row in state.marks]
    points = list(state.points)
    counted = handed_out = 0
    winner = None
    for segment, multiplier in darts:
        if winner is not None:
            msg = 'darts thrown after the turn was already over'
            raise ValueError(msg)
        if segment in FIELDS:
            field = FIELDS.index(segment)
            closing = min(multiplier, CLOSED - marks[seat][field])
            marks[seat][field] += closing
            counted += closing
            extra = multiplier - closing
            still_open = [s for s, row in enumerate(marks) if row[field] < CLOSED]
            if extra and still_open and config.scoring != 'none':
                counted += extra
                for s in still_open if config.scoring == 'cutthroat' else (seat,):
                    points[s] += extra * segment
                    handed_out += extra * segment
        # Checked after every dart, a miss too: in cutthroat another player's points can put the thrower ahead.
        if _has_won(config, marks, points, seat):
            winner = seat
    return TurnResult(LegState(tuple(map(tuple, marks)), tuple(points), winner), counted, handed_out)


def play_leg(config, num_players, turns, starter=0):
    """Replay a leg from its turns (lists of darts, in order). Returns every turn's result."""
    state, seat, results = new_leg(num_players), starter, []
    for darts in turns:
        result = apply_turn(state, seat, config, darts)
        results.append(result)
        state, seat = result.state, (seat + 1) % num_players
    return results
