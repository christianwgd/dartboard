"""
Pure-Python X01 rules. No Django imports, so the module can be tested and reused anywhere.

The same rules are implemented in TypeScript for the browser; both run the shared test vectors in
``shared/x01-vectors.json`` so they cannot drift apart.

A dart is a ``(segment, multiplier)`` pair. Segment is 0 (miss), 1-20 or 25 (bull); multiplier is 0 (miss only),
1, 2 or 3 (not for the bull). The bull is 25 points (single) or 50 points (double bull, counts as a double).
"""
from dataclasses import dataclass
from typing import NamedTuple

IN_RULES = ('straight', 'double')
OUT_RULES = ('straight', 'double', 'master')
MAX_TURN_TOTAL = 180
MAX_DARTS = 3
MAX_SEATS = 8

# Totals that cannot be scored with three darts.
IMPOSSIBLE_TOTALS = frozenset({163, 166, 169, 172, 173, 175, 176, 178, 179})

Dart = tuple[int, int]


@dataclass(frozen=True)
class X01Config:
    start: int = 501
    in_rule: str = 'straight'
    out_rule: str = 'double'
    legs_to_win: int = 1
    sets_to_win: int | None = None

    def __post_init__(self):
        if self.in_rule not in IN_RULES:
            msg = f'unknown in_rule {self.in_rule!r}'
            raise ValueError(msg)
        if self.out_rule not in OUT_RULES:
            msg = f'unknown out_rule {self.out_rule!r}'
            raise ValueError(msg)
        if self.start < 2:
            msg = 'start must be at least 2'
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


class TurnResult(NamedTuple):
    remaining_after: int
    is_bust: bool
    is_checkout: bool


def validate_dart(dart):
    segment, multiplier = dart
    if segment == 0:
        valid = multiplier == 0
    elif segment == 25:
        valid = multiplier in (1, 2)
    else:
        valid = 1 <= segment <= 20 and 1 <= multiplier <= 3
    if not valid:
        msg = f'invalid dart {dart!r}'
        raise ValueError(msg)


def dart_points(dart):
    validate_dart(dart)
    return dart[0] * dart[1]


def validate_total(total):
    if not isinstance(total, int) or isinstance(total, bool) or not 0 <= total <= MAX_TURN_TOTAL:
        msg = f'turn total {total!r} out of range'
        raise ValueError(msg)
    if total in IMPOSSIBLE_TOTALS:
        msg = f'turn total {total} cannot be scored with three darts'
        raise ValueError(msg)


def is_in(config, remaining):
    """Whether a player has already started scoring in this leg (only relevant for double-in).

    A bust reverts the whole turn, including opening the leg, so this is derived from the score alone.
    """
    return config.in_rule == 'straight' or remaining < config.start


def _finishes(config, dart):
    multiplier = dart[1]
    if config.out_rule == 'straight':
        return True
    if config.out_rule == 'double':
        return multiplier == 2
    return multiplier in (2, 3)


_DART_SCORES = frozenset({0, 25, 50} | {s * m for s in range(1, 21) for m in (1, 2, 3)})


def _checkout_totals(out_rule):
    """Every score that can be finished in one turn (up to three darts) under ``out_rule``."""
    last = {2 * s for s in range(1, 21)} | {50}
    if out_rule == 'master':
        last |= {3 * s for s in range(1, 21)}
    return frozenset(a + b + c for a in _DART_SCORES for b in _DART_SCORES for c in last)


CHECKOUT_TOTALS = {rule: _checkout_totals(rule) for rule in ('double', 'master')}


def _dead_end(config, remaining):
    """Remaining scores that can never be finished with the chosen out rule."""
    return remaining == 1 and config.out_rule != 'straight'


def apply_turn(remaining, config, *, total=None, darts=None):
    """Apply one turn to ``remaining`` and return ``(remaining_after, is_bust, is_checkout)``.

    Give either ``total`` (quick entry, darts unknown) or ``darts`` (a list of 1-3 ``(segment, multiplier)``).
    With a total, reaching exactly 0 counts as a checkout and double-in cannot be verified, so the player
    is assumed to be in. Raises ``ValueError`` for impossible input, including darts thrown after the leg
    was won or after a bust.
    """
    if (total is None) == (darts is None):
        msg = 'give exactly one of total or darts'
        raise ValueError(msg)
    if remaining == 0:
        msg = 'leg is already finished'
        raise ValueError(msg)
    if remaining < 0 or (remaining == 1 and config.out_rule != 'straight'):
        msg = f'invalid remaining score {remaining}'
        raise ValueError(msg)
    if total is not None:
        return _apply_total(remaining, config, total)
    return _apply_darts(remaining, config, darts)


def _apply_total(remaining, config, total):
    validate_total(total)
    after = remaining - total
    if after == 0 and config.out_rule != 'straight' and total not in CHECKOUT_TOTALS[config.out_rule]:
        msg = f'{total} cannot be checked out with {config.out_rule} out'
        raise ValueError(msg)
    if after < 0 or _dead_end(config, after):
        return TurnResult(remaining, True, False)
    return TurnResult(after, False, after == 0)


def _apply_darts(remaining, config, darts):
    darts = [tuple(d) for d in darts]
    if not 1 <= len(darts) <= MAX_DARTS:
        msg = 'a turn has 1 to 3 darts'
        raise ValueError(msg)
    for d in darts:
        validate_dart(d)

    current = remaining
    opened = is_in(config, remaining)
    for i, dart in enumerate(darts):
        points = dart_points(dart)
        if not opened:
            if dart[1] != 2:
                continue
            opened = True
        after = current - points
        if after < 0 or _dead_end(config, after) or (after == 0 and not _finishes(config, dart)):
            _ensure_last(darts, i)
            return TurnResult(remaining, True, False)
        current = after
        if after == 0:
            _ensure_last(darts, i)
            return TurnResult(0, False, True)
    return TurnResult(current, False, False)


def _ensure_last(darts, index):
    if index != len(darts) - 1:
        msg = 'darts thrown after the turn was already over'
        raise ValueError(msg)


def leg_starter(leg_index, num_players, first_starter=0):
    """Seat that throws first in a leg. ``leg_index`` counts legs in the match from 0; seats rotate each leg."""
    if num_players < 1:
        msg = 'need at least one player'
        raise ValueError(msg)
    return (first_starter + leg_index) % num_players


def leg_winner(turns):
    """Seat of the first checkout in ``turns`` (a sequence of ``(seat, is_checkout)``), or None."""
    for seat, is_checkout in turns:
        if is_checkout:
            return seat
    return None


class MatchState(NamedTuple):
    legs: tuple  # legs won per seat in the current set (or in the match when no sets are played)
    sets: tuple  # sets won per seat (all zeros when no sets are played)
    winner: int | None  # winning seat, None while the match is open


def match_state(config, num_players, leg_winners):
    """Derive the match score from the winning seat of every finished leg, in order.

    Without sets, the first seat to ``legs_to_win`` legs wins. With sets, legs count within the current set,
    the first seat to ``legs_to_win`` takes the set and leg counts reset; ``sets_to_win`` sets win the match.
    Legs recorded after the match was decided are rejected.
    """
    if not 1 <= num_players <= MAX_SEATS:
        msg = 'a match has 1 to 8 players'
        raise ValueError(msg)
    legs = [0] * num_players
    sets = [0] * num_players
    winner = None
    for seat in leg_winners:
        if winner is not None:
            msg = 'leg recorded after the match was decided'
            raise ValueError(msg)
        if not 0 <= seat < num_players:
            msg = f'unknown seat {seat}'
            raise ValueError(msg)
        legs[seat] += 1
        if legs[seat] < config.legs_to_win:
            continue
        if config.sets_to_win is None:
            winner = seat
            continue
        sets[seat] += 1
        if sets[seat] >= config.sets_to_win:
            winner = seat
        else:
            legs = [0] * num_players
    return MatchState(tuple(legs), tuple(sets), winner)
