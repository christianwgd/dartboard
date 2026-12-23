"""
Statistics of X01 as ORM aggregates over ``LegStat``; other games are in ``games.turnstats``. Every function
runs a fixed number of queries, however many matches exist. Only finished matches count.
"""
from django.db.models import Count, Max, Min, Q, Sum
from django.db.models.functions import TruncMonth, TruncWeek

from games.models import Dart, LegStat, Match, MatchPlayer

RECENT_MATCHES = 20
TREND_POINTS = 200

METRICS = ('avg', 'first9', 'checkoutPct')
BUCKETS = ('match', 'week', 'month')


def three_dart_avg(points, darts):
    return round(3 * points / darts, 2) if darts else None


def percentage(hits, attempts):
    return round(100 * hits / attempts, 1) if attempts else None


def leg_stats(player_id=None, league_id=None, since=None, until=None):
    """Rows of finished matches, narrowed to a player, a league and a period (by the time the leg ended)."""
    rows = LegStat.objects.filter(match__status=Match.Status.DONE)
    if player_id is not None:
        rows = rows.filter(player_id=player_id)
    if league_id is not None:
        rows = rows.filter(match__league_id=league_id)
    if since is not None:
        rows = rows.filter(ended_at__gte=since)
    if until is not None:
        rows = rows.filter(ended_at__lte=until)
    return rows


def player_totals(player_id, league_id=None, since=None, until=None):
    rows = leg_stats(player_id, league_id, since, until)
    t = rows.aggregate(
        legs=Count('pk'), legs_won=Count('pk', filter=Q(won=True)),
        matches=Count('match', distinct=True),
        matches_won=Count('match', distinct=True, filter=Q(match__winner_id=player_id)),
        s_points=Sum('points'), s_darts=Sum('darts'),
        f9_points=Sum('first9_points'), f9_darts=Sum('first9_darts'),
        c180=Sum('c180'), c140=Sum('c140'), c100=Sum('c100'),
        highest_turn=Max('highest_turn'), highest_checkout=Max('checkout'),
        best_leg=Min('darts', filter=Q(won=True, legacy=False)),
        double_darts=Sum('double_darts'), double_hits=Sum('double_hits'),
        busts=Sum('busts'), legacy_legs=Count('pk', filter=Q(legacy=True)),
    )
    return {
        'matches_played': t['matches'], 'matches_won': t['matches_won'],
        'legs_played': t['legs'], 'legs_won': t['legs_won'],
        'avg': three_dart_avg(t['s_points'] or 0, t['s_darts'] or 0),
        'first9_avg': three_dart_avg(t['f9_points'] or 0, t['f9_darts'] or 0),
        'checkout_pct': percentage(t['double_hits'] or 0, t['double_darts'] or 0),
        'highest_checkout': t['highest_checkout'], 'best_leg': t['best_leg'],
        'count180': t['c180'] or 0, 'count140': t['c140'] or 0, 'count100': t['c100'] or 0,
        'highest_turn': t['highest_turn'] or 0, 'busts': t['busts'] or 0, 'darts': t['s_darts'] or 0,
        'score_only_legs': t['legacy_legs'],
        'recent': recent_matches(rows, player_id),
    }


def recent_matches(rows, player_id):
    """The player's last matches with their average and whether they won (3 queries)."""
    grouped = list(
        rows.values('match_id').annotate(
            played_at=Max('ended_at'), s_points=Sum('points'), s_darts=Sum('darts'),
            legacy_legs=Count('pk', filter=Q(legacy=True)), legs_won=Count('pk', filter=Q(won=True)),
        ).order_by('-played_at', '-match_id')[:RECENT_MATCHES],
    )
    return [{
        **match, 'avg': three_dart_avg(g['s_points'], g['s_darts']), 'score_only': g['legacy_legs'] > 0,
    } for g, match in zip(grouped, with_opponents(grouped, player_id))]


def with_opponents(grouped, player_id):
    """Adds who else played and whether ``player_id`` won to rows of ``match_id``, ``played_at``, ``legs_won``."""
    ids = [g['match_id'] for g in grouped]
    winners = dict(Match.objects.filter(pk__in=ids).values_list('pk', 'winner_id'))
    opponents = {}
    for match_id, other in MatchPlayer.objects.filter(match_id__in=ids).exclude(player_id=player_id).order_by(
        'match_id', 'seat',
    ).values_list('match_id', 'player_id'):
        opponents.setdefault(match_id, []).append(other)
    return [{
        'match_id': g['match_id'], 'played_at': g['played_at'], 'legs_won': g['legs_won'],
        'won': winners.get(g['match_id']) == player_id, 'opponent_ids': opponents.get(g['match_id'], []),
    } for g in grouped]


def trend(player_id, metric, bucket, league_id=None, since=None, until=None):  # noqa: PLR0913
    """One point per match, week or month, oldest first: ``(time, value, legs)``. One query."""
    rows = leg_stats(player_id, league_id, since, until)
    if bucket == 'match':
        rows = rows.values('match_id').annotate(t=Max('ended_at'))
        order = ('t', 'match_id')
    else:
        trunc = TruncWeek if bucket == 'week' else TruncMonth
        rows = rows.annotate(t=trunc('ended_at')).values('t')
        order = ('t',)
    rows = rows.annotate(
        n=Count('pk'), s_points=Sum('points'), s_darts=Sum('darts'), f9_points=Sum('first9_points'),
        f9_darts=Sum('first9_darts'), double_darts=Sum('double_darts'), double_hits=Sum('double_hits'),
    ).order_by(*order)
    out = []
    for r in rows:
        if metric == 'avg':
            value = three_dart_avg(r['s_points'], r['s_darts'])
        elif metric == 'first9':
            value = three_dart_avg(r['f9_points'], r['f9_darts'])
        else:
            value = percentage(r['double_hits'], r['double_darts'])
        if value is not None:
            out.append({'t': r['t'], 'value': value, 'n': r['n']})
    return out[-TREND_POINTS:]


def field_hits(player_id, league_id=None, since=None, until=None, mode=Match.Mode.X01):
    """How often each field was hit, most first: ``(segment, multiplier, n)``. Totals have no darts."""
    darts = Dart.objects.filter(
        turn__player_id=player_id, turn__leg__match__status=Match.Status.DONE, turn__leg__match__mode=mode,
    )
    if league_id is not None:
        darts = darts.filter(turn__leg__match__league_id=league_id)
    if since is not None:
        darts = darts.filter(turn__leg__ended_at__gte=since)
    if until is not None:
        darts = darts.filter(turn__leg__ended_at__lte=until)
    return list(
        darts.values('segment', 'multiplier').annotate(n=Count('pk')).order_by('-n', '-segment', '-multiplier'),
    )


def shared_matches(a, b, mode):
    """Finished matches of a game both players threw in, and how many each of them won."""
    shared = (
        Match.objects.filter(status=Match.Status.DONE, mode=mode, players__player_id=a)
        .filter(players__player_id=b).values('pk')
    )
    return shared, Match.objects.filter(pk__in=shared).aggregate(
        matches=Count('pk'), a_won=Count('pk', filter=Q(winner_id=a)), b_won=Count('pk', filter=Q(winner_id=b)),
    )


def head_to_head(a, b):
    """Matches both players threw in (finished only): who won how many matches and legs, and each average."""
    shared, totals = shared_matches(a, b, Match.Mode.X01)
    per_player = {
        r['player_id']: r for r in LegStat.objects.filter(match_id__in=shared, player_id__in=(a, b))
        .values('player_id').annotate(
            legs_won=Count('pk', filter=Q(won=True)), s_points=Sum('points'), s_darts=Sum('darts'),
        )
    }

    def side(player_id, matches_won):
        r = per_player.get(player_id, {})
        return {
            'player_id': player_id, 'matches_won': matches_won, 'legs_won': r.get('legs_won', 0),
            'avg': three_dart_avg(r.get('s_points') or 0, r.get('s_darts') or 0),
        }
    return {'matches': totals['matches'], 'a': side(a, totals['a_won']), 'b': side(b, totals['b_won'])}
