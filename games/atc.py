"""
Pure-Python rules of Around the Clock. No Django imports, like ``games.x01``.

The same rules are implemented in TypeScript for the browser; both run the shared games in
``shared/atc-vectors.json`` so they cannot drift apart.

Everyone hits 1 to 20 in order, then the bull if ``bull`` is on. Only a dart in the number a player is on counts:

- ``one``: single, double and treble all move on by one number.
- ``multiplier``: a double moves on by two numbers, a treble by three, but never past the bull.
- ``doubles``: only doubles count, and only the inner bull.

The first player to hit everything wins the leg. How far a player is, is kept as what they have ``left``,
which counts down to 0 like a score in X01.
"""
from dataclasses import dataclass
from typing import NamedTuple

from games.x01 import MAX_DARTS, validate_dart

NUMBERS = 20
BULL = 25
ADVANCE = ('one', 'multiplier', 'doubles')


@dataclass(frozen=True)
class AtcConfig:
    advance: str = 'one'
    bull: bool = True
    legs_to_win: int = 1
    sets_to_win: int | None = None

    def __post_init__(self):
        if self.advance not in ADVANCE:
            msg = f'unknown advance {self.advance!r}'
            raise ValueError(msg)
        if self.legs_to_win < 1:
            msg = 'legs_to_win must be at least 1'
            raise ValueError(msg)
        if self.sets_to_win is not None and self.sets_to_win < 1:
            msg = 'sets_to_win must be at least 1'
            raise ValueError(msg)

    @property
    def start(self):
        """What everyone has left at the start of a leg."""
        return NUMBERS + int(self.bull)

    @classmethod
    def from_dict(cls, data):
        """Build a config from a JSON-style dict; missing keys use the defaults."""
        return cls(**{k: v for k, v in data.items() if k in cls.__dataclass_fields__})


class TurnResult(NamedTuple):
    left: int
    hits: int  # darts that counted
    moved: int  # numbers moved on; more than the hits when multipliers count


def target(config, left):
    """The number to hit next (25 is the bull), or None when everything is hit."""
    if left == 0:
        return None
    number = config.start - left + 1
    return number if number <= NUMBERS else BULL


def _moves(config, left, dart):
    segment, multiplier = dart
    if segment != target(config, left) or (config.advance == 'doubles' and multiplier != 2):
        return 0
    if config.advance == 'multiplier' and segment != BULL:
        return min(multiplier, NUMBERS + 1 - segment)
    return 1


def apply_turn(left, config, darts):
    """Throw 1 to 3 darts. Raises ``ValueError`` for impossible input, also for darts after the win."""
    if not 1 <= left <= config.start:
        msg = 'leg is already finished' if left == 0 else f'cannot have {left} left'
        raise ValueError(msg)
    darts = [tuple(d) for d in darts]
    if not 1 <= len(darts) <= MAX_DARTS:
        msg = 'a turn has 1 to 3 darts'
        raise ValueError(msg)
    before, hits = left, 0
    for dart in darts:
        validate_dart(dart)
        if left == 0:
            msg = 'darts thrown after the turn was already over'
            raise ValueError(msg)
        moves = _moves(config, left, dart)
        left -= moves
        hits += moves > 0
    return TurnResult(left, hits, before - left)
