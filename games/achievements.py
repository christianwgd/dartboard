"""
Achievements: what players reached, over every finished match of every game.

Nothing is stored. The matches are gone through in the order they were played, and a level is earned in the
match that first reached its goal. So matches from before an achievement existed count, and undoing or deleting
a match takes back what it gave. Computer opponents are treated as if they were not there: they earn nothing,
and a match against them alone counts like practice, not as a win. ``evaluate`` runs a fixed number of queries;
``results`` keeps its answer until another match is finished, undone or deleted.
"""
from collections import defaultdict
from dataclasses import dataclass
from typing import NamedTuple

from django.db.models import Count, F, Max, Min, Q, Sum
from django.utils import timezone

from games.models import Dart, Leg, LegStat, Match, MatchPlayer, Turn
from games.x01 import MAX_DARTS
from player.models import Player

X01, CRICKET, ATC = Match.Mode.X01, Match.Mode.CRICKET, Match.Mode.ATC

COUNT = 'count'  # adds up over the matches
BEST = 'best'  # the highest value counts
LEAST = 'least'  # the lowest value counts

BULL = 25
BREAKFAST = 26  # the sum of 20, 5 and 1, everyone's most common bad turn
NINE_MARKS = 9
STUBBORN_DARTS = 10
COMEBACK_LEAD = 2
CROWD = 4
NIGHT_ENDS = 5  # o'clock


@dataclass(frozen=True)
class Medal:
    key: str
    name: str
    glyph: str  # up to four characters on the face of the medal
    group: str
    goals: tuple
    many: str  # the goal in words, with {n}
    one: str = ''  # for a goal of 1
    kind: str = COUNT

    def text(self, goal):
        return self.one if goal == 1 and self.one else self.many.format(n=f'{goal:,}')

    def reached(self, value, goal):
        return value <= goal if self.kind == LEAST else value >= goal


SCORING, FINISHING, TRICKS, CLOCKWORK, WINNING, PLAYING = (
    'Scoring', 'Finishing', 'Trick shots', 'Cricket and Clock', 'Winning', 'At the oche',
)

MEDALS = (
    Medal('ton', 'Ton up', '100', SCORING, (1, 10, 100, 500), 'Score 100 or more in {n} turns',
          'Score 100 or more in a turn'),
    Medal('big', 'Heavy hitter', '140', SCORING, (1, 10, 50, 200), 'Score 140 or more in {n} turns',
          'Score 140 or more in a turn'),
    Medal('max', 'Maximum', '180', SCORING, (1, 5, 25, 100), 'Throw {n} scores of 180', 'Throw a 180'),
    Medal('average', 'On form', 'AVG', SCORING, (30, 40, 50, 60, 80, 100), 'Average {n} over an X01 match', kind=BEST),
    Medal('leg', 'Short work', '501', SCORING, (30, 24, 21, 18, 15, 9), 'Win a leg of 501 in {n} darts or fewer',
          kind=LEAST),

    Medal('checkout', 'Big fish', '170', FINISHING, (40, 60, 80, 100, 130, 170), 'Check out {n} or more', kind=BEST),
    Medal('doubles', 'Every double', 'D', FINISHING, (3, 7, 14, 21),
          'Finish legs on {n} different doubles, the bull included'),
    Medal('bull', 'Bullseye finish', '50', FINISHING, (1, 5, 20), 'Finish {n} legs on the bull',
          'Finish a leg on the bull'),
    Medal('clinical', 'Ice cold', '1/1', FINISHING, (1, 10, 50),
          'Win {n} legs with your only dart at a double', 'Win a leg with your only dart at a double'),
    Medal('madhouse', 'Madhouse', 'D1', FINISHING, (1, 5), 'Finish {n} legs on double 1', 'Finish a leg on double 1'),
    Medal('stubborn', 'Got there in the end', '10+', FINISHING, (1, 10),
          'Win {n} legs that took 10 or more darts at a double', 'Win a leg that took 10 or more darts at a double'),

    Medal('shanghai', 'Shanghai', 'SDT', TRICKS, (1, 5, 20),
          'Hit the single, double and treble of one number in a turn, {n} times',
          'Hit the single, double and treble of one number in a turn'),
    Medal('hattrick', 'Hat trick', 'BBB', TRICKS, (1, 5, 20), 'Put three darts in the bull in a turn, {n} times',
          'Put three darts in the bull in one turn'),
    Medal('bed', 'Three in a bed', '3x', TRICKS, (1, 5, 20),
          'Put all three darts in the same double or treble, {n} times',
          'Put all three darts in the same double or treble'),
    Medal('breakfast', 'Bed and breakfast', '26', TRICKS, (1, 10, 50), 'Score 26 with 20, 5 and 1, {n} times',
          'Score 26 with 20, 5 and 1'),
    Medal('wall', 'Redecorating', '0', TRICKS, (1, 10), 'Miss the board with all three darts, {n} times',
          'Miss the board with all three darts'),

    Medal('ninemarks', 'Nine marks', '9', CLOCKWORK, (1, 5, 20), 'Score nine marks in a Cricket turn, {n} times',
          'Score nine marks in a Cricket turn'),
    Medal('marksman', 'Marksman', 'MPR', CLOCKWORK, (1, 1.5, 2, 3, 4), 'Reach {n} marks per round in a Cricket match',
          'Reach 1 mark per round in a Cricket match', kind=BEST),
    Medal('perfect', 'Three for three', '3/3', CLOCKWORK, (1, 10, 50),
          'Hit with all three darts of a turn in Around the Clock, {n} times',
          'Hit with all three darts of a turn in Around the Clock'),
    Medal('round', 'Round trip', '1-20', CLOCKWORK, (80, 60, 45, 30, 21),
          'Win Around the Clock in {n} darts or fewer, with any hit and the bull', kind=LEAST),

    Medal('wins', 'Winner', 'W', WINNING, (1, 10, 50, 100, 250), 'Win {n} matches', 'Win a match'),
    Medal('streak', 'On a roll', '>>>', WINNING, (3, 5, 10), 'Win {n} matches in a row', kind=BEST),
    Medal('whitewash', 'Whitewash', '3-0', WINNING, (1, 10, 50),
          'Win {n} matches of two or more legs without losing one',
          'Win a match of two or more legs without losing one'),
    Medal('decider', 'Nerves of steel', '1-1', WINNING, (1, 10, 50), 'Win {n} matches in the deciding leg',
          'Win a match in the deciding leg'),
    Medal('comeback', 'Comeback', '0-2', WINNING, (1, 5, 20), 'Win {n} matches after being two behind',
          'Win a match after being two legs or sets behind'),
    Medal('robbery', 'Daylight robbery', '?!', WINNING, (1, 5, 20),
          'Win {n} X01 matches although someone had a better average',
          'Win an X01 match although someone had a better average'),
    Medal('crowd', 'Last one standing', '4+', WINNING, (1, 5, 25), 'Win {n} matches with four or more players',
          'Win a match with four or more players'),
    Medal('allround', 'All-rounder', '3', WINNING, (3,), 'Win a match of X01, Cricket and Around the Clock'),

    Medal('matches', 'Regular', '#', PLAYING, (1, 25, 100, 250, 500), 'Finish {n} matches', 'Finish your first match'),
    Medal('darts', 'Strong arm', '1K', PLAYING, (500, 1000, 5000, 10000, 50000), 'Throw {n} darts'),
    Medal('days', 'Creature of habit', '365', PLAYING, (3, 10, 50, 100), 'Play on {n} different days'),
    Medal('rivals', 'Everybody knows you', '1v1', PLAYING, (2, 5, 10), 'Play against {n} different people'),
    Medal('marathon', 'Marathon', '42K', PLAYING, (3, 5, 10), 'Finish {n} matches in one day', kind=BEST),
    Medal('night', 'Night owl', '0:00', PLAYING, (1, 10), 'Finish {n} matches between midnight and five',
          'Finish a match between midnight and five'),
)
BY_KEY = {m.key: m for m in MEDALS}
ORDER = {m.key: i for i, m in enumerate(MEDALS)}


class Earned(NamedTuple):
    level: int  # 1 is the first
    at: object
    match_id: int


class Standing:
    """How far one player is with one achievement."""

    __slots__ = ('earned', 'value')

    def __init__(self):
        self.value = None
        self.earned = []


class Award(NamedTuple):
    player_id: int
    medal: Medal
    level: int
    at: object
    match_id: int


class Results:
    def __init__(self, standings):
        self.standings = standings  # {player id: {key: Standing}}
        self.holders = defaultdict(int)
        self.awards = []
        for player_id, mine in standings.items():
            for key, standing in mine.items():
                if standing.earned:
                    self.holders[key] += 1
                # Two levels at once are one award, the higher one.
                by_match = {e.match_id: e for e in standing.earned}
                self.awards.extend(Award(player_id, BY_KEY[key], *e) for e in by_match.values())

    def of_player(self, player_id):
        return self.standings.get(player_id, {})

    def of_match(self, match_id):
        """What the match gave its players, the rarest first."""
        return sorted((a for a in self.awards if a.match_id == match_id), key=self._rarity)

    def latest(self, limit):
        """The newest awards. Of the many a match can give a player only the rarest is here."""
        best = {}
        for award in sorted(self.awards, key=self._rarity):
            best.setdefault((award.match_id, award.player_id), award)
        return sorted(best.values(), key=lambda a: (a.at, a.match_id), reverse=True)[:limit]

    def _rarity(self, award):
        left = len(award.medal.goals) - award.level
        return self.holders[award.medal.key], left, ORDER[award.medal.key], award.player_id


def _facts():
    """What every player did in every finished match: ``{(match, player): {fact: value}}`` (7 queries)."""
    facts = defaultdict(lambda: defaultdict(int))
    done = Match.Status.DONE

    for r in LegStat.objects.filter(match__status=done).values('match_id', 'player_id').annotate(
        points=Sum('points'), thrown=Sum('darts'), ton=Sum('c100'), big=Sum('c140'), most=Sum('c180'),
        checkout=Max('checkout'),
        leg=Min('darts', filter=Q(won=True, legacy=False, match__config__start=501)),
        clinical=Count('pk', filter=Q(won=True, double_darts=1, double_hits=1)),
        stubborn=Count('pk', filter=Q(won=True, double_darts__gte=STUBBORN_DARTS)),
    ):
        fact = facts[r['match_id'], r['player_id']]
        fact.update(ton=r['ton'], big=r['big'], max=r['most'], checkout=r['checkout'], leg=r['leg'],
                    clinical=r['clinical'], stubborn=r['stubborn'], darts=r['thrown'])
        fact['average'] = 3 * r['points'] / r['thrown'] if r['thrown'] else None

    turns = Turn.objects.filter(leg__match__status=done, player__isnull=False)
    for r in turns.exclude(leg__match__mode=X01).values(
        'player_id', match=F('leg__match_id'), mode=F('leg__match__mode'),
    ).annotate(
        s_marks=Sum('marks'), thrown=Sum('darts_used'),
        nine=Count('pk', filter=Q(marks=NINE_MARKS)), perfect=Count('pk', filter=Q(marks=MAX_DARTS)),
    ):
        fact = facts[r['match'], r['player_id']]
        fact['darts'] = r['thrown']
        if r['mode'] == CRICKET:
            fact['ninemarks'] = r['nine']
            fact['marksman'] = 3 * (r['s_marks'] or 0) / r['thrown']
        else:
            fact['perfect'] = r['perfect']

    for r in turns.filter(
        leg__match__mode=ATC, leg__winner_id=F('player_id'),
        leg__match__config__advance='one', leg__match__config__bull=True,
    ).values('leg_id', 'player_id', match=F('leg__match_id')).annotate(thrown=Sum('darts_used')):
        fact = facts[r['match'], r['player_id']]
        fact['round'] = min(fact['round'] or r['thrown'], r['thrown'])

    darts = Dart.objects.filter(turn__leg__match__status=done, turn__player__isnull=False)
    for match_id, player_id, segment in darts.filter(
        turn__is_checkout=True, turn__leg__match__mode=X01, idx=F('turn__darts_used'), multiplier=2,
    ).values_list('turn__leg__match_id', 'turn__player_id', 'segment'):
        fact = facts[match_id, player_id]
        fact['doubles'] = (fact['doubles'] or set()) | {segment}
        fact['bull'] += segment == BULL
        fact['madhouse'] += segment == 1

    _tricks(facts, darts)
    return facts


def _tricks(facts, darts):
    """Turns whose three darts make a pattern. Around the Clock is left out: it only knows hits and misses."""
    whole = darts.exclude(turn__leg__match__mode=ATC).values(
        'turn_id', match=F('turn__leg__match_id'), player=F('turn__player_id'), mode=F('turn__leg__match__mode'),
    ).annotate(
        n=Count('pk'), low=Min('segment'), high=Max('segment'), total=Sum('segment'),
        rings=Count('multiplier', distinct=True), ring=Max('multiplier'),
    ).filter(Q(n=MAX_DARTS) & (Q(low=F('high')) | Q(low=1, high=20, total=BREAKFAST, ring=1)))
    for r in whole:
        fact = facts[r['match'], r['player']]
        number = r['low']
        if number != r['high']:
            fact['breakfast'] += 1
        elif number == 0:
            fact['wall'] += r['mode'] == X01
        elif number == BULL:
            fact['hattrick'] += 1
        elif r['rings'] == MAX_DARTS:
            fact['shanghai'] += 1
        elif r['rings'] == 1 and r['ring'] > 1 and (number, r['ring']) != (20, 3):  # that one is a 180
            fact['bed'] += 1


def _course(config, winners, champion):
    """How the ``champion`` won: ``(without losing a leg, in the deciding leg, after being two behind)``."""
    need, sets_needed = config.get('legs_to_win', 1), config.get('sets_to_win')
    legs, sets = defaultdict(int), defaultdict(int)
    behind = decider = False
    for i, winner in enumerate(winners):
        rivals = [p for p in {*legs, *sets} if p != champion]
        if i == len(winners) - 1:
            decider = need > 1 or bool(sets_needed and sets_needed > 1)
            decider = decider and legs[champion] == need - 1 and any(legs[p] == need - 1 for p in rivals)
            decider = decider and (not sets_needed or any(sets[p] == sets_needed - 1 for p in rivals))
        legs[winner] += 1
        if sets_needed and legs[winner] >= need:
            sets[winner] += 1
            legs.clear()
        score = sets if sets_needed else legs
        behind = behind or any(score[p] - score[champion] >= COMEBACK_LEAD for p in list(score) if p != champion)
    return len(winners) > 1 and set(winners) == {champion}, decider, behind


class _Career:
    """The running totals of one player."""

    def __init__(self):
        self.standings = {m.key: Standing() for m in MEDALS}
        self.seen = defaultdict(set)
        self.streak = 0
        self.per_day = defaultdict(int)

    def add(self, key, value, at, match_id):
        if not value:
            return
        medal, standing = BY_KEY[key], self.standings[key]
        if standing.value is None:
            standing.value = value
        elif medal.kind == COUNT:
            standing.value += value
        else:
            standing.value = (min if medal.kind == LEAST else max)(standing.value, value)
        while len(standing.earned) < len(medal.goals):
            if not medal.reached(standing.value, medal.goals[len(standing.earned)]):
                break
            standing.earned.append(Earned(len(standing.earned) + 1, at, match_id))

    def collect(self, key, items, at, match_id):
        """Counts different things: only those not seen before add to the total."""
        new = set(items) - self.seen[key]
        self.seen[key] |= new
        self.add(key, len(new), at, match_id)


def evaluate():
    facts = _facts()
    seats, winners = defaultdict(list), defaultdict(list)
    done = Match.Status.DONE
    for match_id, player_id in MatchPlayer.objects.filter(match__status=done).order_by('match_id', 'seat').values_list(
        'match_id', 'player_id',
    ):
        seats[match_id].append(player_id)
    for match_id, winner in Leg.objects.filter(match__status=done, winner__isnull=False).order_by('pk').values_list(
        'match_id', 'winner_id',
    ):
        winners[match_id].append(winner)

    computers = set(Player.objects.filter(computer_average__isnull=False).values_list('pk', flat=True))
    careers = defaultdict(_Career)
    matches = Match.objects.filter(status=done).values('pk', 'mode', 'config', 'winner_id', 'created_at', 'finished_at')
    for match in sorted(matches, key=lambda m: (m['finished_at'] or m['created_at'], m['pk'])):
        players = seats[match['pk']]
        people = [p for p in players if p not in computers]
        for player_id in people:
            _add_match(careers[player_id], player_id, match, people, winners[match['pk']], facts)
    return Results({player_id: career.standings for player_id, career in careers.items()})


def _add_match(career, player_id, match, players, winners, facts):  # noqa: PLR0913
    pk, at = match['pk'], match['finished_at'] or match['created_at']
    fact = facts.get((pk, player_id), {})

    def add(key, value):
        career.add(key, value, at, pk)

    for key, value in fact.items():
        if key == 'doubles':
            career.collect('doubles', value or (), at, pk)
        else:
            add(key, value)

    ended = timezone.localtime(at)
    day = timezone.localtime(match['created_at']).date()
    career.per_day[day] += 1
    add('matches', 1)
    add('marathon', career.per_day[day])
    add('night', ended.hour < NIGHT_ENDS)
    career.collect('days', [day], at, pk)
    career.collect('rivals', [p for p in players if p != player_id], at, pk)

    if len(players) < 2:
        return
    if match['winner_id'] != player_id:
        career.streak = 0
        return
    career.streak += 1
    clean, decider, behind = _course(match['config'] or {}, winners, player_id)
    mine = fact.get('average')
    others = [facts[pk, p].get('average') for p in players if p != player_id and (pk, p) in facts]
    add('wins', 1)
    add('streak', career.streak)
    add('whitewash', clean)
    add('decider', decider)
    add('comeback', behind)
    add('robbery', mine is not None and any(other is not None and other > mine for other in others))
    add('crowd', len(players) >= CROWD)
    career.collect('allround', [match['mode']], at, pk)


_kept = (None, None)


def results():
    """``evaluate``, kept until the finished matches change."""
    state = Match.objects.filter(status=Match.Status.DONE).aggregate(
        n=Count('pk'), last=Max('finished_at'), newest=Max('pk'), sum=Sum('pk'),
    )
    key = tuple(state.values())
    global _kept  # noqa: PLW0603
    kept_key, kept = _kept
    if kept_key != key:
        kept = evaluate()
        _kept = (key, kept)
    return kept
