import uuid
from datetime import datetime
from typing import Literal, Optional, Union

from ninja import Schema
from pydantic import Field


class ErrorOut(Schema):
    detail: str


class CsrfOut(Schema):
    csrfToken: str


class LoginIn(Schema):
    username: str
    password: str


class PlayerOut(Schema):
    id: int
    nickname: Optional[str] = None
    displayName: str
    avatarUrl: Optional[str] = None
    isActive: bool = True
    favouriteDouble: Optional[Literal[20, 16]] = None
    computerAverage: Optional[int] = None  # only computer opponents have one


class ComputerIn(Schema):
    average: int = Field(..., ge=10, le=120)


class PlayerPatchIn(Schema):
    nickname: Optional[str] = Field(None, max_length=50)


class MeOut(Schema):
    id: int
    username: str
    firstName: str
    lastName: str
    isStaff: bool
    player: Optional[PlayerOut] = None


class LeagueOut(Schema):
    id: int
    name: str
    playerIds: list[int]
    managerIds: list[int]
    isManager: bool


class MatchConfig(Schema):
    start: int = Field(..., ge=101, le=1001)
    inRule: Literal['straight', 'double']
    outRule: Literal['straight', 'double', 'master']
    legsToWin: int = Field(..., ge=1, le=11)
    setsToWin: Optional[int] = Field(..., ge=1, le=7)


class CricketMatchConfig(Schema):
    scoring: Literal['standard', 'cutthroat', 'none']
    legsToWin: int = Field(..., ge=1, le=11)
    setsToWin: Optional[int] = Field(..., ge=1, le=7)


class AtcMatchConfig(Schema):
    """Around the Clock: what a hit is worth, and whether the bull comes after 20."""

    advance: Literal['one', 'multiplier', 'doubles']
    bull: bool
    legsToWin: int = Field(..., ge=1, le=11)
    setsToWin: Optional[int] = Field(..., ge=1, le=7)


class Dart(Schema):
    # Ranges are checked by the rules of the game so the error is a plain `detail` message.
    segment: int
    multiplier: int


class MatchLeagueOut(Schema):
    id: int
    name: str


class MatchPlayerOut(Schema):
    seat: int
    playerId: int
    displayName: str
    avatarUrl: Optional[str] = None
    legsWon: int
    setsWon: int
    favouriteDouble: Optional[Literal[20, 16]] = None
    computerAverage: Optional[int] = None


class TurnOut(Schema):
    id: uuid.UUID
    seat: int
    ord: int
    total: int
    remainingAfter: int
    isBust: bool
    isCheckout: bool
    marks: Optional[int] = None  # Cricket: marks that counted; Around the Clock: darts that hit
    dartsUsed: int
    darts: list[Dart]


class LegOut(Schema):
    id: int
    index: int
    setNo: Optional[int] = None
    ord: int
    starterSeat: int
    winnerSeat: Optional[int] = None
    turns: list[TurnOut]


class MatchSummaryOut(Schema):
    id: int
    mode: Literal['x01', 'cricket', 'atc']
    config: Union[MatchConfig, CricketMatchConfig, AtcMatchConfig]  # the one that belongs to `mode`
    status: Literal['live', 'done', 'aborted']
    league: Optional[MatchLeagueOut] = None
    createdAt: datetime
    finishedAt: Optional[datetime] = None
    winnerPlayerId: Optional[int] = None
    createdById: Optional[int] = None
    players: list[MatchPlayerOut]


class MatchOut(MatchSummaryOut):
    legs: list[LegOut]


class MatchConflictOut(Schema):
    detail: str
    match: MatchOut


class MatchCreateIn(Schema):
    mode: Literal['x01', 'cricket', 'atc']
    config: Union[MatchConfig, CricketMatchConfig, AtcMatchConfig]  # the one that belongs to `mode`
    playerIds: list[int] = Field(..., min_length=1, max_length=8)
    leagueId: Optional[int] = None
    # The finished match this one repeats; its watch link then shows the new match.
    rematchOf: Optional[int] = None


class WatchLinkOut(Schema):
    token: Optional[str] = None


class WatchDartsIn(Schema):
    turnNumber: int = Field(..., ge=0)
    darts: list[Dart] = Field(..., max_length=3)


class AwardOut(Schema):
    """A level of an achievement that a player reached in a match."""

    playerId: int
    displayName: str
    avatarUrl: Optional[str] = None
    key: str
    name: str
    glyph: str
    group: str
    text: str  # what the player did for it
    level: int  # 1 is the first
    levels: int
    holders: int  # players who have the achievement, at any level
    at: datetime
    matchId: int


class AchievementHolderOut(Schema):
    playerId: int
    level: int


class AchievementOut(Schema):
    """An achievement and how far one player is with it."""

    key: str
    name: str
    glyph: str
    group: str
    kind: Literal['count', 'best', 'least']  # adds up, highest value, lowest value
    goals: list[float]
    texts: list[str]  # the goal of each level in words
    level: int  # 0 while nothing is reached
    value: Optional[float] = None  # what the next goal is compared with
    earned: list[datetime]  # when each level was reached
    matchId: Optional[int] = None  # the match of the latest level
    holders: list[AchievementHolderOut]  # everyone who has it, the highest level first


class WatchOut(Schema):
    version: str
    match: MatchOut
    darts: list[Dart]
    awards: list[AwardOut]  # what a finished match gave its players


class TurnIn(Schema):
    id: uuid.UUID
    legIndex: int
    seat: int
    darts: Optional[list[Dart]] = Field(None, min_length=1, max_length=3)
    total: Optional[int] = None
    clientTs: Optional[datetime] = None


class StatsFilter(Schema):
    leagueId: Optional[int] = None
    from_: Optional[datetime] = Field(None, alias='from')
    to: Optional[datetime] = None


class RecentMatchOut(Schema):
    matchId: int
    playedAt: datetime
    avg: Optional[float] = None
    won: bool
    legsWon: int
    opponentIds: list[int]
    scoreOnly: bool = False


class PlayerStatsOut(Schema):
    playerId: int
    matchesPlayed: int
    matchesWon: int
    legsPlayed: int
    legsWon: int
    avg: Optional[float] = None
    first9Avg: Optional[float] = None
    checkoutPct: Optional[float] = None
    highestCheckout: Optional[int] = None
    bestLeg: Optional[int] = None
    count180: int
    count140: int
    count100: int
    highestTurn: int
    busts: int
    darts: int
    scoreOnlyLegs: int
    recent: list[RecentMatchOut]


class AtcNumberOut(Schema):
    """Darts thrown at a number (25 is the bull) and how many of them hit."""

    number: int
    darts: int
    hits: int


class AtcStatsOut(Schema):
    """`hitRate` is the percentage of darts that hit; `recent` carries it as `avg`."""

    playerId: int
    matchesPlayed: int
    matchesWon: int
    legsPlayed: int
    legsWon: int
    hitRate: Optional[float] = None
    bestLeg: Optional[int] = None
    bestTurn: int
    perfectTurns: int
    hits: int
    darts: int
    numbers: list[AtcNumberOut]
    recent: list[RecentMatchOut]


class CricketStatsOut(Schema):
    """`mpr` is marks per round of three darts; `recent` carries it as `avg`."""

    playerId: int
    matchesPlayed: int
    matchesWon: int
    legsPlayed: int
    legsWon: int
    mpr: Optional[float] = None
    bestLeg: Optional[int] = None
    bestTurn: int
    count9: int
    count5: int
    marks: int
    darts: int
    recent: list[RecentMatchOut]


class TrendPointOut(Schema):
    t: datetime
    value: float
    n: int


class FieldHitsOut(Schema):
    segment: int
    multiplier: int
    n: int


class HeadToHeadSideOut(Schema):
    playerId: int
    matchesWon: int
    legsWon: int
    avg: Optional[float] = None


class HeadToHeadOut(Schema):
    matches: int
    a: HeadToHeadSideOut
    b: HeadToHeadSideOut


# Training

class TrainingDart(Schema):
    segment: int
    multiplier: int


class TrainingIn(Schema):
    """`level` and `finishes` belong to the checkout trainer, `target` and `ring` to 100 darts."""

    playerId: int
    drill: Literal['bobs27', 'checkout', 'number']
    level: Optional[Literal['40', '80', '120', '170']] = None
    finishes: list[int] = Field(default_factory=list, max_length=10)
    target: Optional[int] = None
    ring: Literal['any', 'double', 'treble'] = 'any'
    darts: list[TrainingDart] = Field(..., min_length=1, max_length=100)
    finishedAt: datetime


class TrainingSessionOut(Schema):
    """`variant` says what can be compared: the level of the checkout trainer, or a field like `D16`."""

    id: uuid.UUID
    drill: Literal['bobs27', 'checkout', 'number']
    variant: str
    score: int
    hits: int
    darts: int
    finishedAt: datetime
    canDelete: bool


class DoubleRateOut(Schema):
    """Darts thrown at a double in X01 matches (25 is the bull) and how many of them hit."""

    number: int
    darts: int
    hits: int


class TrainingOut(Schema):
    """`sessions` has the latest 500, newest first."""

    playerId: int
    sessions: list[TrainingSessionOut]
    doubles: list[DoubleRateOut]
