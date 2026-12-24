"""
Pure-Python rules of the training games. No Django imports, like ``games.x01``.

The same rules are implemented in TypeScript for the browser; both run the shared games in
``shared/training-vectors.json`` so they cannot drift apart.

- ``bobs27``: start on 27 points and throw three darts at every double from 1 to 20 and the bull. Each hit
  adds the double; three misses take it off. The game ends when no points are left.
- ``checkout``: ten scores to finish with a double, three darts each. The score is how many were finished.
- ``number``: 100 darts at one field: a whole number (a double counts two points, a treble three), or only
  its double or treble (a point per hit).

A session is judged as a whole from its darts, so only finished sessions are valid.
"""
from dataclasses import dataclass
from typing import NamedTuple

from games.x01 import CHECKOUT_TOTALS, MAX_DARTS, X01Config, apply_turn, validate_dart

BOBS27, CHECKOUT, NUMBER = DRILLS = ('bobs27', 'checkout', 'number')

BULL = 25
BOBS27_START = 27
BOBS27_TARGETS = (*range(1, 21), BULL)
FINISHES = 10
RANGES = {'40': (2, 40), '80': (41, 80), '120': (81, 120), '170': (121, 170)}
NUMBER_DARTS = 100
RINGS = {'any': (1, 2, 3), 'double': (2,), 'treble': (3,)}
_DOUBLE_OUT = X01Config()


@dataclass(frozen=True)
class Drill:
    """What is played. ``variant`` names what can be compared over time, like ``D16`` or finishes up to ``80``."""

    name: str
    level: str | None = None
    finishes: tuple[int, ...] = ()
    target: int | None = None
    ring: str = 'any'

    def __post_init__(self):
        check = {BOBS27: self._check_bobs27, CHECKOUT: self._check_checkout, NUMBER: self._check_number}.get(self.name)
        if check is None:
            msg = f'unknown training game {self.name!r}'
            raise ValueError(msg)
        check()

    def _check_bobs27(self):
        pass

    def _check_checkout(self):
        if self.level not in RANGES:
            msg = f'unknown level {self.level!r}'
            raise ValueError(msg)
        low, high = RANGES[self.level]
        if len(self.finishes) != FINISHES or not all(
            low <= n <= high and n in CHECKOUT_TOTALS['double'] for n in self.finishes
        ):
            msg = f'this needs {FINISHES} finishes from {low} to {high}'
            raise ValueError(msg)

    def _check_number(self):
        fits = self.target in range(1, 21) or (self.target == BULL and self.ring != 'treble')
        if self.ring not in RINGS or not fits:
            msg = 'there is no such field on the board'
            raise ValueError(msg)

    @property
    def variant(self):
        if self.name == CHECKOUT:
            return self.level
        if self.name == NUMBER:
            return {'any': '', 'double': 'D', 'treble': 'T'}[self.ring] + str(self.target)
        return ''


class Result(NamedTuple):
    score: int
    hits: int  # darts that hit, or finishes made


def judge(drill, darts):
    """The result of a finished session. Raises ``ValueError`` when darts are missing or left over."""
    darts = [tuple(d) for d in darts]
    for dart in darts:
        validate_dart(dart)
    return {BOBS27: _bobs27, CHECKOUT: _checkout, NUMBER: _number}[drill.name](drill, darts)


def _ensure(finished):
    if not finished:
        msg = 'the darts do not make a finished session'
        raise ValueError(msg)


def bobs27_length(darts):
    """How many of ``darts`` a game of Bob's 27 takes before it is over."""
    for length in range(MAX_DARTS, len(darts), MAX_DARTS):
        try:
            _bobs27(None, darts[:length])
        except ValueError:
            continue
        return length
    return len(darts)


def _bobs27(_drill, darts):
    score, hits, thrown = BOBS27_START, 0, 0
    for target in BOBS27_TARGETS:
        turn = darts[thrown:thrown + MAX_DARTS]
        _ensure(len(turn) == MAX_DARTS)
        thrown += MAX_DARTS
        hit = turn.count((target, 2))
        hits += hit
        score += 2 * target * (hit or -1)
        if score <= 0:
            break
    _ensure(thrown == len(darts))
    return Result(max(score, 0), hits)


def _checkout(drill, darts):
    made, thrown = 0, 0
    for finish in drill.finishes:
        for count in range(1, MAX_DARTS + 1):
            _ensure(thrown + count <= len(darts))
            result = apply_turn(finish, _DOUBLE_OUT, darts=darts[thrown:thrown + count])
            if result.is_bust or result.is_checkout:
                break
        thrown += count
        made += int(result.is_checkout)
    _ensure(thrown == len(darts))
    return Result(made, made)


def _number(drill, darts):
    _ensure(len(darts) == NUMBER_DARTS)
    hits = [m for segment, m in darts if segment == drill.target and m in RINGS[drill.ring]]
    return Result(sum(hits) if drill.ring == 'any' else len(hits), len(hits))
