"""
State transitions of a match: create, record a turn, undo the last turn, abort.

Every function runs in one transaction and locks the match row first, so two scoreboards writing to
the same match are applied one after the other. The scoring rules come from ``games.x01``,
``games.cricket`` and ``games.atc``; this module only stores their results and keeps the leg and match
bookkeeping (darts thrown, winners, legs and sets won) consistent. All of that bookkeeping is recomputed
from the legs, so an undo restores it exactly.
"""
from dataclasses import dataclass

from django.db import transaction
from django.utils import timezone

from games import atc, cricket, legstats, x01
from games.models import Dart, Leg, Match, MatchPlayer, Turn
from player.models import League, Player


class ServiceError(Exception):
    """Base class; ``status`` is the HTTP status the API answers with."""

    status = 400

    def __init__(self, detail, match_id=None):
        super().__init__(detail)
        self.detail = detail
        self.match_id = match_id


class BadRequestError(ServiceError):
    status = 400


class NotFoundError(ServiceError):
    status = 404


class ConflictError(ServiceError):
    status = 409


class InvalidTurnError(ServiceError):
    status = 422


@dataclass(frozen=True)
class TurnInput:
    id: object
    leg_index: int
    seat: int
    darts: list | None = None  # list of (segment, multiplier)
    total: int | None = None
    client_ts: object = None


RULES = {Match.Mode.X01: x01.X01Config, Match.Mode.CRICKET: cricket.CricketConfig, Match.Mode.ATC: atc.AtcConfig}


def mode_of(config):
    return next(mode for mode, rules in RULES.items() if isinstance(config, rules))


def config_dict(config):
    if isinstance(config, atc.AtcConfig):
        return {
            'advance': config.advance, 'bull': config.bull,
            'legs_to_win': config.legs_to_win, 'sets_to_win': config.sets_to_win,
        }
    if isinstance(config, cricket.CricketConfig):
        return {'scoring': config.scoring, 'legs_to_win': config.legs_to_win, 'sets_to_win': config.sets_to_win}
    return {
        'start': config.start, 'in_rule': config.in_rule, 'out_rule': config.out_rule,
        'legs_to_win': config.legs_to_win, 'sets_to_win': config.sets_to_win,
    }


def config_of(match):
    return RULES[match.mode].from_dict(match.config or {})


def _lock(match_id):
    try:
        return Match.objects.select_for_update().get(pk=match_id)
    except Match.DoesNotExist:
        msg = 'Match not found.'
        raise NotFoundError(msg, match_id) from None


def _legs(match):
    return list(match.legs.order_by('pk'))


def _seat_players(match):
    return {mp.seat: mp for mp in match.players.select_related('player').order_by('seat')}


def can_finish_with_one_dart(out_rule, remaining):
    """Whether a single dart at ``remaining`` ends the leg. None when the out rule has no double to aim at."""
    if out_rule == 'straight':
        return None
    if remaining == 50 or (0 < remaining <= 40 and remaining % 2 == 0):
        return True
    return out_rule == 'master' and 0 < remaining <= 60 and remaining % 3 == 0


def darts_at_double(config, remaining, darts):
    """Darts thrown while the score before the dart could be finished with that one dart."""
    if config.out_rule == 'straight':
        return None
    count = 0
    for i in range(len(darts)):
        before = remaining if i == 0 else x01.apply_turn(remaining, config, darts=darts[:i]).remaining_after
        if can_finish_with_one_dart(config.out_rule, before):
            count += 1
    return count


def _sync_score(match, seats, legs):
    """Recompute legs/sets won from the finished legs. Returns the ``x01.MatchState``."""
    config = config_of(match)
    seat_of = {mp.player_id: seat for seat, mp in seats.items()}
    state = x01.match_state(config, len(seats), [seat_of[leg.winner_id] for leg in legs if leg.ended_at])
    for seat, mp in seats.items():
        if (mp.legs_won, mp.sets_won) != (state.legs[seat], state.sets[seat]):
            mp.legs_won, mp.sets_won = state.legs[seat], state.sets[seat]
            mp.save(update_fields=['legs_won', 'sets_won'])
    return state


@transaction.atomic
def create_match(user, config, player_ids, league_id=None):
    """Create a live match with its first leg. The type of ``config`` decides the game."""
    if not 1 <= len(player_ids) <= x01.MAX_SEATS:
        msg = 'A match has 1 to 8 players.'
        raise BadRequestError(msg)
    if len(set(player_ids)) != len(player_ids):
        msg = 'Players must be distinct.'
        raise BadRequestError(msg)
    players = {p.pk: p for p in Player.objects.filter(pk__in=player_ids)}
    if len(players) != len(player_ids):
        msg = 'Unknown player.'
        raise BadRequestError(msg)
    if all(p.computer_average for p in players.values()):
        msg = 'At least one person has to play.'
        raise BadRequestError(msg)
    league = None
    if league_id is not None:
        league = League.objects.filter(pk=league_id).first()
        if league is None:
            msg = 'Unknown league.'
            raise BadRequestError(msg)
        members = set(league.players.values_list('pk', flat=True))
        if not set(player_ids) <= members:
            msg = 'All players must be members of the league.'
            raise BadRequestError(msg)
    match = Match.objects.create(
        league=league, mode=mode_of(config), config=config_dict(config), created_by=user,
    )
    MatchPlayer.objects.bulk_create(
        MatchPlayer(match=match, player=players[pk], seat=seat) for seat, pk in enumerate(player_ids)
    )
    Leg.objects.create(
        match=match, set_no=1 if config.sets_to_win else None, ord=1,
        starter_seat=x01.leg_starter(0, len(player_ids)),
    )
    return match


def _left(config, turns, data):
    """What the seat that throws has left before this turn."""
    return next((t.remaining_after for t in reversed(turns) if t.seat == data.seat), config.start)


def _x01_turn(config, turns, data, darts):
    """The stored fields of an X01 turn."""
    remaining = _left(config, turns, data)
    result = x01.apply_turn(remaining, config, darts=darts, total=data.total)
    return {
        'total': remaining - result.remaining_after, 'remaining_after': result.remaining_after,
        'is_bust': result.is_bust, 'is_checkout': result.is_checkout,
        'darts_at_double': darts_at_double(config, remaining, darts) if darts is not None else None,
    }


def _cricket_turn(config, leg, count, turns, darts):
    """The stored fields of a Cricket turn; the marks so far follow from the darts of the leg."""
    if darts is None:
        msg = 'Cricket needs the darts, not a total.'
        raise ValueError(msg)
    thrown = [[(d.segment, d.multiplier) for d in t.darts.all()] for t in turns]
    result = cricket.play_leg(config, count, [*thrown, darts], leg.starter_seat)[-1]
    return {
        'total': result.points, 'remaining_after': 0, 'is_checkout': result.state.winner is not None,
        'marks': result.marks,
    }


def _atc_turn(config, turns, data, darts):
    """The stored fields of a turn of Around the Clock."""
    if darts is None:
        msg = 'Around the Clock needs the darts, not a total.'
        raise ValueError(msg)
    result = atc.apply_turn(_left(config, turns, data), config, darts)
    return {
        'total': result.moved, 'remaining_after': result.left, 'is_checkout': result.left == 0, 'marks': result.hits,
    }


def _expected_seat(leg, turns, count):
    return leg.starter_seat if not turns else (turns[-1].seat + 1) % count


@transaction.atomic
def record_turn(match_id, data):
    """Apply a turn. Returns ``(match, created)``; ``created`` is False for a retry of a stored turn."""
    match = _lock(match_id)
    existing = Turn.objects.filter(pk=data.id).select_related('leg').first()
    if existing is not None:
        if existing.leg.match_id != match.pk:
            msg = 'This turn id belongs to another match.'
            raise ConflictError(msg, match.pk)
        return match, False
    if match.status != Match.Status.LIVE:
        msg = 'The match is not live.'
        raise ConflictError(msg, match.pk)

    config = config_of(match)
    seats = _seat_players(match)
    legs = _legs(match)
    leg = legs[-1]
    if data.leg_index != len(legs) - 1:
        msg = 'That leg is not the open leg.'
        raise ConflictError(msg, match.pk)
    turns = leg.turns.order_by('ord')
    is_cricket = match.mode == Match.Mode.CRICKET
    turns = list(turns.prefetch_related('darts') if is_cricket else turns)
    if data.seat != _expected_seat(leg, turns, len(seats)):
        msg = "It is not that seat's turn."
        raise ConflictError(msg, match.pk)

    if (data.darts is None) == (data.total is None):
        msg = 'Give either darts or total.'
        raise InvalidTurnError(msg, match.pk)
    try:
        darts = [tuple(d) for d in data.darts] if data.darts is not None else None
        if is_cricket:
            scored = _cricket_turn(config, leg, len(seats), turns, darts)
        elif match.mode == Match.Mode.ATC:
            scored = _atc_turn(config, turns, data, darts)
        else:
            scored = _x01_turn(config, turns, data, darts)
    except ValueError as exc:
        raise InvalidTurnError(str(exc), match.pk) from exc

    now = timezone.now()
    player = seats[data.seat].player
    turn = Turn.objects.create(
        id=data.id, leg=leg, seat=data.seat, player=player, ord=len(turns) + 1,
        darts_used=len(darts) if darts is not None else 3, created_at=now, client_ts=data.client_ts, **scored,
    )
    if darts is not None:
        Dart.objects.bulk_create(
            Dart(turn=turn, idx=i, segment=s, multiplier=m, points=s * m)
            for i, (s, m) in enumerate(darts, start=1)
        )
    leg.darts_total += turn.darts_used
    if turn.is_checkout:
        leg.winner, leg.ended_at = player, now
        _close_leg(match, seats, legs, leg)
    else:
        leg.save(update_fields=['darts_total'])
    return match, True


def _close_leg(match, seats, legs, leg):
    leg.save(update_fields=['darts_total', 'winner', 'ended_at'])
    legstats.write_leg(leg)
    sets_before = sum(mp.sets_won for mp in seats.values())
    state = _sync_score(match, seats, legs)
    if state.winner is not None:
        match.status, match.winner, match.finished_at = Match.Status.DONE, seats[state.winner].player, leg.ended_at
        match.save(update_fields=['status', 'winner', 'finished_at'])
        return
    new_set = sum(state.sets) > sets_before
    Leg.objects.create(
        match=match,
        set_no=None if leg.set_no is None else leg.set_no + int(new_set),
        ord=1 if new_set else leg.ord + 1,
        starter_seat=x01.leg_starter(len(legs), len(seats)),
    )


@transaction.atomic
def undo_last_turn(match_id):
    """Remove the last turn of the match and undo everything it caused."""
    match = _lock(match_id)
    if match.status == Match.Status.ABORTED:
        msg = 'The match was aborted.'
        raise ConflictError(msg, match.pk)
    turn = Turn.objects.filter(leg__match=match).select_related('leg').order_by('-leg_id', '-ord').first()
    if turn is None:
        msg = 'There is no turn to undo.'
        raise ConflictError(msg, match.pk)
    leg = turn.leg
    # A leg opened after the checkout holds no turns yet; drop it.
    match.legs.filter(pk__gt=leg.pk).delete()
    leg.darts_total -= turn.darts_used
    leg.winner, leg.ended_at = None, None
    leg.save(update_fields=['darts_total', 'winner', 'ended_at'])
    turn.delete()
    legstats.remove_leg(leg.pk)
    if match.status == Match.Status.DONE:
        match.status, match.winner, match.finished_at = Match.Status.LIVE, None, None
        match.save(update_fields=['status', 'winner', 'finished_at'])
    _sync_score(match, _seat_players(match), _legs(match))
    return match


@transaction.atomic
def abort_match(match_id):
    match = _lock(match_id)
    if match.status != Match.Status.LIVE:
        msg = 'The match is not live.'
        raise ConflictError(msg, match.pk)
    match.status, match.finished_at = Match.Status.ABORTED, timezone.now()
    match.save(update_fields=['status', 'finished_at'])
    return match
