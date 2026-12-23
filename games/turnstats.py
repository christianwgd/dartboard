"""
Statistics of the games that are not X01, as aggregates over the turns themselves: their turns store the
marks and always have darts, so nothing has to be kept next to them. Every function runs a fixed number of
queries. Only finished matches count. Periods go by the time a leg ended, as in ``games.stats``.
"""
from django.db.models import Count, F, Max, Q, Sum
from django.db.models.functions import TruncMonth, TruncWeek

from games.models import Match, Turn
from games.stats import RECENT_MATCHES, TREND_POINTS, shared_matches, three_dart_avg, with_opponents

NINE_MARKS = 9
FIVE_MARKS = 5


def finished_turns(mode, player_id, league_id=None, since=None, until=None):
    turns = Turn.objects.filter(player_id=player_id, leg__match__mode=mode, leg__match__status=Match.Status.DONE)
    if league_id is not None:
        turns = turns.filter(leg__match__league_id=league_id)
    if since is not None:
        turns = turns.filter(leg__ended_at__gte=since)
    if until is not None:
        turns = turns.filter(leg__ended_at__lte=until)
    return turns


def _won_legs(player_id):
    return Count('leg', distinct=True, filter=Q(leg__winner_id=player_id))


def marks_per_round(row):
    return three_dart_avg(row['s_marks'] or 0, row['s_darts'] or 0)


def cricket_totals(player_id, league_id=None, since=None, until=None):
    turns = finished_turns(Match.Mode.CRICKET, player_id, league_id, since, until)
    t = turns.aggregate(
        matches=Count('leg__match', distinct=True),
        matches_won=Count('leg__match', distinct=True, filter=Q(leg__match__winner_id=player_id)),
        legs=Count('leg', distinct=True), legs_won=_won_legs(player_id),
        s_marks=Sum('marks'), s_darts=Sum('darts_used'), best_turn=Max('marks'),
        nine=Count('pk', filter=Q(marks=NINE_MARKS)), five=Count('pk', filter=Q(marks__gte=FIVE_MARKS)),
    )
    return {
        'matches_played': t['matches'], 'matches_won': t['matches_won'],
        'legs_played': t['legs'], 'legs_won': t['legs_won'], 'mpr': marks_per_round(t),
        'best_leg': best_leg(turns, player_id), 'best_turn': t['best_turn'] or 0,
        'count9': t['nine'], 'count5': t['five'], 'marks': t['s_marks'] or 0, 'darts': t['s_darts'] or 0,
        'recent': recent_matches(turns, player_id, marks_per_round),
    }


def best_leg(turns, player_id):
    """Fewest darts in a leg the player won, or None."""
    legs = turns.filter(leg__winner_id=player_id).values('leg_id').annotate(s_darts=Sum('darts_used'))
    return legs.order_by('s_darts').values_list('s_darts', flat=True).first()


def recent_matches(turns, player_id, value):
    grouped = list(
        turns.values(match_id=F('leg__match_id')).annotate(
            played_at=Max('leg__ended_at'), legs_won=_won_legs(player_id),
            s_marks=Sum('marks'), s_darts=Sum('darts_used'),
        ).order_by('-played_at', '-match_id')[:RECENT_MATCHES],
    )
    return [{**match, 'avg': value(g)} for g, match in zip(grouped, with_opponents(grouped, player_id))]


def trend(mode, player_id, value, bucket, league_id=None, since=None, until=None):  # noqa: PLR0913
    """One point per match, week or month, oldest first, like ``games.stats.trend``. One query."""
    turns = finished_turns(mode, player_id, league_id, since, until)
    if bucket == 'match':
        rows, order = turns.values('leg__match_id').annotate(t=Max('leg__ended_at')), ('t', 'leg__match_id')
    else:
        trunc = TruncWeek if bucket == 'week' else TruncMonth
        rows, order = turns.annotate(t=trunc('leg__ended_at')).values('t'), ('t',)
    rows = rows.annotate(
        n=Count('leg', distinct=True), s_marks=Sum('marks'), s_darts=Sum('darts_used'),
    ).order_by(*order)
    return [{'t': r['t'], 'value': value(r), 'n': r['n']} for r in rows][-TREND_POINTS:]


def head_to_head(mode, a, b, value):
    shared, totals = shared_matches(a, b, mode)

    def side(player_id, matches_won):
        r = Turn.objects.filter(player_id=player_id, leg__match__in=shared).aggregate(
            legs_won=_won_legs(player_id), s_marks=Sum('marks'), s_darts=Sum('darts_used'),
        )
        return {'player_id': player_id, 'matches_won': matches_won, 'legs_won': r['legs_won'], 'avg': value(r)}
    return {'matches': totals['matches'], 'a': side(a, totals['a_won']), 'b': side(b, totals['b_won'])}
