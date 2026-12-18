"""Helpers that play scripted matches through the real services; shared by the tests of several apps."""
import uuid

from games import services, x01
from games.models import LegStat, Match, Turn


def play(match_id, script):
    """Record ``(seat, spec)`` turns in order. ``spec`` is a turn total or a list of ``(segment, multiplier)``."""
    for seat, spec in script:
        leg_index = Match.objects.get(pk=match_id).legs.count() - 1
        by_darts = isinstance(spec, list)
        services.record_turn(match_id, services.TurnInput(
            id=uuid.uuid4(), leg_index=leg_index, seat=seat,
            darts=spec if by_darts else None, total=None if by_darts else spec,
        ))


def quick_match(players, script, *, start=501, legs_to_win=1, league_id=None, out_rule='double'):  # noqa: PLR0913
    config = x01.X01Config(start=start, out_rule=out_rule, legs_to_win=legs_to_win)
    match = services.create_match(None, config, [p.pk for p in players], league_id)
    play(match.pk, script)
    match.refresh_from_db()
    return match


def move_to(match, when):
    """Pretend the match was played at ``when`` (legs, turns, statistics and the match itself)."""
    match.legs.filter(ended_at__isnull=False).update(ended_at=when)
    Turn.objects.filter(leg__match=match).update(created_at=when)
    LegStat.objects.filter(match=match).update(ended_at=when)
    Match.objects.filter(pk=match.pk).update(created_at=when, finished_at=when if match.finished_at else None)


# Seat 0 starts and wins a 501 leg in nine darts; seat 1 scores 60 and 45 with totals only.
WIN_501_SEAT0 = [
    (0, 180), (1, 60), (0, 180), (1, 45), (0, [(20, 3), (19, 3), (12, 2)]),
]
