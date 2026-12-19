"""
Per-leg statistics of X01: one ``LegStat`` row per player and finished leg. Other games have none.

The rows are a snapshot of the ``Turn`` rows, written when a leg ends (``write_leg``), removed when its checkout
is undone, and rebuilt from the turns by ``rebuild`` (management command ``rebuild_legstats`` and the data
migration). The functions take the model classes as arguments so the migration can pass its historical models.
"""
from dataclasses import dataclass

from django.db import transaction

CHUNK = 500
MODE = 'x01'
FIRST_NINE = 9


@dataclass(frozen=True)
class Models:
    Leg: type
    Turn: type
    LegStat: type


def current_models():
    from games.models import Leg, LegStat, Turn  # noqa: PLC0415 - avoids an import cycle with services
    return Models(Leg, Turn, LegStat)


def _turn_points(turn):
    """A bust throws darts but scores nothing, whatever total was stored."""
    return 0 if turn.is_bust else turn.total


def leg_rows(leg, turns):
    """Statistics of every player who threw in the finished ``leg``; ``turns`` is in throwing order."""
    by_player = {}
    for turn in turns:
        if turn.player_id is not None:
            by_player.setdefault(turn.player_id, []).append(turn)
    rows = []
    for player_id, mine in by_player.items():
        points = [_turn_points(t) for t in mine]
        first_points = first_darts = 0
        for turn, scored in zip(mine, points):
            if first_darts >= FIRST_NINE:
                break
            first_points += scored
            first_darts += turn.darts_used
        won = leg.winner_id == player_id
        winning = next((t for t in mine if t.is_checkout), None) if won else None
        tracked = [t.darts_at_double for t in mine if t.darts_at_double is not None]
        rows.append({
            'leg_id': leg.pk, 'match_id': leg.match_id, 'player_id': player_id, 'ended_at': leg.ended_at,
            'won': won, 'legacy': all(t.legacy for t in mine),
            'darts': sum(t.darts_used for t in mine), 'points': sum(points),
            'first9_points': first_points, 'first9_darts': first_darts,
            'c180': sum(p == 180 for p in points), 'c140': sum(p >= 140 for p in points),
            'c100': sum(p >= 100 for p in points), 'highest_turn': max(points),
            'busts': sum(t.is_bust for t in mine),
            'checkout': winning.total if winning else None,
            'double_darts': sum(tracked),
            'double_hits': 1 if winning is not None and winning.darts_at_double is not None else 0,
        })
    return rows


def write_leg(leg, models=None):
    """(Re)write the rows of one leg. A leg that has not ended, or is not X01, has none."""
    models = models or current_models()
    with transaction.atomic():
        models.LegStat.objects.filter(leg_id=leg.pk).delete()
        if leg.ended_at is None or leg.match.mode != MODE:
            return
        turns = list(models.Turn.objects.filter(leg_id=leg.pk).order_by('ord'))
        models.LegStat.objects.bulk_create(models.LegStat(**row) for row in leg_rows(leg, turns))


def remove_leg(leg_id, models=None):
    (models or current_models()).LegStat.objects.filter(leg_id=leg_id).delete()


def rebuild(models=None):
    """Delete every row and recreate them from the turns. Safe to run again; returns the number of rows."""
    models = models or current_models()
    created = 0
    with transaction.atomic():
        models.LegStat.objects.all().delete()
        last_pk = 0
        while True:
            ended = models.Leg.objects.filter(pk__gt=last_pk, ended_at__isnull=False, match__mode=MODE)
            legs = list(ended.order_by('pk')[:CHUNK])
            if not legs:
                break
            last_pk = legs[-1].pk
            turns = {}
            for turn in models.Turn.objects.filter(leg_id__in=[leg.pk for leg in legs]).order_by('leg_id', 'ord'):
                turns.setdefault(turn.leg_id, []).append(turn)
            rows = [models.LegStat(**row) for leg in legs for row in leg_rows(leg, turns.get(leg.pk, []))]
            models.LegStat.objects.bulk_create(rows, batch_size=CHUNK)
            created += len(rows)
    return created
