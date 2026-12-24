"""How often a player hits each double in X01 matches, which shows what to practise."""
from collections import defaultdict

from django.db.models import F, Q

from games.models import Dart, Match

BULL_LEFT, BULL = 50, 25
HIGHEST_FINISH = 170
RECENT_DARTS = 6000  # what was thrown long ago says little about today


def aimed_double(left):
    """The double that finishes ``left`` with one dart, or None."""
    if left == BULL_LEFT:
        return BULL
    return left // 2 if left % 2 == 0 and 0 < left <= 40 else None


def double_rates(player_id):
    """``(number, darts, hits)`` for every double the player threw at with a double to finish. One query."""
    darts = Dart.objects.filter(
        turn__player_id=player_id, turn__leg__match__mode=Match.Mode.X01,
        turn__leg__match__status=Match.Status.DONE, turn__leg__match__config__out_rule='double',
    ).annotate(
        left_after=F('turn__remaining_after'), scored=F('turn__total'), bust=F('turn__is_bust'),
    ).filter(
        Q(bust=True, left_after__lte=HIGHEST_FINISH) | Q(bust=False, left_after__lte=HIGHEST_FINISH - F('scored')),
    ).order_by('-turn__created_at', 'turn_id', 'idx').values_list(
        'idx', 'segment', 'multiplier', 'points', 'left_after', 'scored', 'bust',
    )[:RECENT_DARTS]
    thrown, hits = defaultdict(int), defaultdict(int)
    left = 0
    for idx, segment, multiplier, points, left_after, scored, bust in darts:
        if idx == 1:
            left = left_after if bust else left_after + scored
        number = aimed_double(left)
        if number is not None:
            thrown[number] += 1
            hits[number] += (segment, multiplier) == (number, 2)
        left -= points
    return [{'number': n, 'darts': thrown[n], 'hits': hits[n]} for n in sorted(thrown)]
