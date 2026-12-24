from datetime import datetime
from typing import Literal, Optional

from django.conf import settings
from django.contrib.auth import authenticate, login, logout
from django.http import HttpResponse
from django.middleware.csrf import CsrfViewMiddleware, get_token
from django.shortcuts import get_object_or_404
from ninja import NinjaAPI, Query, Status
from ninja.security import django_auth

import dartboard
from api.schemas import (
    AchievementOut, AtcMatchConfig, AtcNumberOut, AtcStatsOut, AwardOut, CricketMatchConfig, CricketStatsOut, CsrfOut,
    ErrorOut,
    FieldHitsOut, HeadToHeadOut, HeadToHeadSideOut, LeagueOut, LoginIn, MatchConfig, MatchConflictOut,
    MatchCreateIn, MatchOut, MatchSummaryOut, MeOut, PlayerOut, PlayerPatchIn, PlayerStatsOut, StatsFilter,
    TrendPointOut, TurnIn, WatchDartsIn, WatchLinkOut, WatchOut,
)
from api.serializers import (
    achievements_out, avatar_urls, awards_out, display_name, detail_queryset, league_out, match_out,
    match_summaries_out, me_out, player_out, summary_queryset,
)
from api import people, training
from api.people import ensure_player
from games import achievements, atc, cricket, services, stats, turnstats, watch, x01
from games.models import Match
from player.models import League, Player

api = NinjaAPI(
    title='Dartboard API',
    version=dartboard.__version__,
    auth=django_auth,
    urls_namespace='api-v1',
    docs_url='/docs' if settings.DEBUG else None,
)


def _csrf_failure(request):
    """Run Django's CSRF check for an endpoint without session auth (login).

    django-ninja 1.8 has no `csrf` switch: its views are exempt from the middleware and the
    session auth checks the token itself. Unauthenticated POSTs must do the same.
    """
    return CsrfViewMiddleware(lambda r: None).process_view(request, None, (), {})


people.register(api)
training.register(api)


def _current_player(user):
    return getattr(user, 'player', None)


# Auth

@api.get('/auth/csrf', auth=None, response=CsrfOut, tags=['auth'], operation_id='auth_csrf')
def csrf(request):
    """Sets the csrftoken cookie and returns the token for the X-CSRFToken header."""
    return CsrfOut(csrfToken=get_token(request))


@api.post(
    '/auth/login', auth=None, response={200: MeOut, 400: ErrorOut, 403: ErrorOut},
    tags=['auth'], operation_id='auth_login',
)
def login_view(request, payload: LoginIn):
    if _csrf_failure(request) is not None:
        return Status(403, ErrorOut(detail='CSRF check failed.'))
    user = authenticate(request, username=payload.username, password=payload.password)
    if user is None:
        return Status(400, ErrorOut(detail='Wrong username or password.'))
    login(request, user)
    return Status(200, me_out(user))


@api.post('/auth/logout', response={204: None, 401: ErrorOut, 403: ErrorOut}, tags=['auth'], operation_id='auth_logout')
def logout_view(request):
    logout(request)
    return Status(204, None)


# Current user

@api.get('/me', response={200: MeOut, 401: ErrorOut}, tags=['me'], operation_id='me')
def me(request):
    ensure_player(request.user)  # a fresh install's first superuser has no player yet
    return me_out(request.user)


@api.patch(
    '/me/player', response={200: PlayerOut, 401: ErrorOut, 403: ErrorOut, 404: ErrorOut},
    tags=['me'], operation_id='me_player_update',
)
def update_my_player(request, payload: PlayerPatchIn):
    player = ensure_player(request.user)
    if 'nickname' in payload.model_fields_set:
        player.nickname = (payload.nickname or '').strip() or None
        player.save(update_fields=['nickname'])
    return Status(200, player_out(player))


# Players

@api.get('/players', response={200: list[PlayerOut], 401: ErrorOut}, tags=['players'], operation_id='players_list')
def list_players(request, includeInactive: bool = False):
    """Active players by display name. Staff can add `includeInactive=true` to also get deactivated ones."""
    players = Player.objects.select_related('user').filter(computer_average=None)
    if not (includeInactive and request.user.is_staff):
        players = players.filter(user__is_active=True)
    players = list(players)
    urls = avatar_urls(p.user for p in players)
    players.sort(key=lambda p: (display_name(p).casefold(), p.pk))
    return Status(200, [player_out(p, urls) for p in players])


@api.get('/computers', response={200: list[PlayerOut], 401: ErrorOut}, tags=['players'], operation_id='computers_list')
def list_computers(request):
    """Computer opponents, the weakest first. They throw in quick play only."""
    computers = Player.objects.filter(computer_average__isnull=False).order_by('computer_average')
    return Status(200, [player_out(p, {}) for p in computers.select_related('user')])


@api.get(
    '/players/{player_id}', response={200: PlayerOut, 401: ErrorOut, 404: ErrorOut},
    tags=['players'], operation_id='players_detail',
)
def get_player(request, player_id: int):
    return Status(200, player_out(get_object_or_404(Player.objects.select_related('user'), pk=player_id)))


# Leagues

@api.get('/leagues', response={200: list[LeagueOut], 401: ErrorOut}, tags=['leagues'], operation_id='leagues_list')
def list_leagues(request):
    me_player = _current_player(request.user)
    leagues = League.objects.prefetch_related('players', 'managers')
    return Status(200, [league_out(league, me_player) for league in leagues])


@api.get(
    '/leagues/{league_id}', response={200: LeagueOut, 401: ErrorOut, 404: ErrorOut},
    tags=['leagues'], operation_id='leagues_detail',
)
def get_league(request, league_id: int):
    league = get_object_or_404(League.objects.prefetch_related('players', 'managers'), pk=league_id)
    return Status(200, league_out(league, _current_player(request.user)))


# Matches

MATCH_LIST_LIMIT_MAX = 100


def _service_error(error):
    """Response for a failed service call; conflicts carry the current match so a client can resync."""
    if isinstance(error, services.ConflictError):
        match = detail_queryset().get(pk=error.match_id)
        return Status(409, MatchConflictOut(detail=error.detail, match=match_out(match)))
    return Status(error.status, ErrorOut(detail=error.detail))


def _match_response(match_id):
    return match_out(detail_queryset().get(pk=match_id))


MATCH_RULES = {Match.Mode.X01: MatchConfig, Match.Mode.CRICKET: CricketMatchConfig, Match.Mode.ATC: AtcMatchConfig}


@api.post(
    '/matches', response={201: MatchOut, 400: ErrorOut, 401: ErrorOut, 403: ErrorOut},
    tags=['matches'], operation_id='matches_create',
)
def create_match(request, payload: MatchCreateIn):
    rules = payload.config
    if not isinstance(rules, MATCH_RULES[payload.mode]):
        return Status(400, ErrorOut(detail='These rules belong to another game.'))
    if payload.mode == Match.Mode.CRICKET:
        config = cricket.CricketConfig(rules.scoring, rules.legsToWin, rules.setsToWin)
    elif payload.mode == Match.Mode.ATC:
        config = atc.AtcConfig(
            rules.advance, bull=rules.bull, legs_to_win=rules.legsToWin, sets_to_win=rules.setsToWin,
        )
    else:
        config = x01.X01Config(rules.start, rules.inRule, rules.outRule, rules.legsToWin, rules.setsToWin)
    try:
        match = services.create_match(request.user, config, payload.playerIds, payload.leagueId)
    except services.ServiceError as error:
        return _service_error(error)
    if payload.rematchOf is not None:
        watch.follow_rematch(request.user, payload.rematchOf, match)
    return Status(201, _match_response(match.pk))


@api.get(
    '/matches', response={200: list[MatchSummaryOut], 401: ErrorOut}, tags=['matches'],
    operation_id='matches_list',
)
def list_matches(  # noqa: PLR0913
    request, status: Optional[Literal['live', 'done', 'aborted']] = None, playerId: Optional[int] = None,
    leagueId: Optional[int] = None, limit: int = 20, before: Optional[datetime] = None,
):
    """Newest first. `before` pages backwards: pass the `createdAt` of the last match you have."""
    matches = Match.objects.all()
    if status:
        matches = matches.filter(status=status)
    if playerId is not None:
        matches = matches.filter(players__player_id=playerId)
    if leagueId is not None:
        matches = matches.filter(league_id=leagueId)
    if before is not None:
        matches = matches.filter(created_at__lt=before)
    limit = max(1, min(limit, MATCH_LIST_LIMIT_MAX))
    matches = list(summary_queryset(matches).order_by('-created_at', '-pk')[:limit])
    return Status(200, match_summaries_out(matches))


@api.get(
    '/matches/{match_id}', response={200: MatchOut, 401: ErrorOut, 404: ErrorOut}, tags=['matches'],
    operation_id='matches_detail',
)
def get_match(request, match_id: int):
    return Status(200, match_out(get_object_or_404(detail_queryset(), pk=match_id)))


@api.post(
    '/matches/{match_id}/turns',
    response={
        200: MatchOut, 201: MatchOut, 401: ErrorOut, 403: ErrorOut, 404: ErrorOut, 409: MatchConflictOut,
        422: ErrorOut,
    },
    tags=['matches'], operation_id='matches_turn_record',
)
def record_turn(request, match_id: int, payload: TurnIn):
    """Record a turn. Safe to retry: the same `id` again answers 200 with the current match."""
    data = services.TurnInput(
        id=payload.id, leg_index=payload.legIndex, seat=payload.seat,
        darts=None if payload.darts is None else [(d.segment, d.multiplier) for d in payload.darts],
        total=payload.total, client_ts=payload.clientTs,
    )
    try:
        _, created = services.record_turn(match_id, data)
    except services.ServiceError as error:
        return _service_error(error)
    return Status(201 if created else 200, _match_response(match_id))


@api.delete(
    '/matches/{match_id}/turns/last',
    response={200: MatchOut, 401: ErrorOut, 403: ErrorOut, 404: ErrorOut, 409: MatchConflictOut},
    tags=['matches'], operation_id='matches_turn_undo',
)
def undo_last_turn(request, match_id: int):
    try:
        services.undo_last_turn(match_id)
    except services.ServiceError as error:
        return _service_error(error)
    return Status(200, _match_response(match_id))


@api.post(
    '/matches/{match_id}/abort',
    response={200: MatchOut, 401: ErrorOut, 403: ErrorOut, 404: ErrorOut, 409: MatchConflictOut},
    tags=['matches'], operation_id='matches_abort',
)
def abort_match(request, match_id: int):
    try:
        services.abort_match(match_id)
    except services.ServiceError as error:
        return _service_error(error)
    return Status(200, _match_response(match_id))


# Achievements

def _awards_of(match_id, status):
    if status != Match.Status.DONE:
        return []
    results = achievements.results()
    return awards_out(results, results.of_match(match_id))


@api.get(
    '/matches/{match_id}/achievements', response={200: list[AwardOut], 401: ErrorOut, 404: ErrorOut},
    tags=['achievements'], operation_id='achievements_of_match',
)
def match_achievements(request, match_id: int):
    """What the players of a finished match reached in it, the rarest first. Empty while it is live."""
    return Status(200, _awards_of(match_id, get_object_or_404(Match, pk=match_id).status))


@api.get(
    '/achievements/latest', response={200: list[AwardOut], 401: ErrorOut},
    tags=['achievements'], operation_id='achievements_latest',
)
def latest_achievements(request, limit: int = 6):
    """The newest achievements of everyone, one per player and match."""
    results = achievements.results()
    return Status(200, awards_out(results, results.latest(max(1, min(limit, 50)))))


@api.get(
    '/achievements/players/{player_id}', response={200: list[AchievementOut], 401: ErrorOut, 404: ErrorOut},
    tags=['achievements'], operation_id='achievements_of_player',
)
def player_achievements(request, player_id: int):
    """Every achievement, how far the player is with it and who has it."""
    player = get_object_or_404(Player, pk=player_id)
    return Status(200, achievements_out(achievements.results(), player.pk))


# Watching

NOT_YOURS = ErrorOut(detail='Only the players of this match can share it.')


def _shareable(request, match_id):
    match = get_object_or_404(Match, pk=match_id)
    return match, watch.may_share(request.user, match)


@api.get(
    '/matches/{match_id}/watch-link', response={200: WatchLinkOut, 401: ErrorOut, 403: ErrorOut, 404: ErrorOut},
    tags=['watch'], operation_id='watch_link_get',
)
def get_watch_link(request, match_id: int):
    """The token of the match's watch link, or null when it is not shared."""
    match, allowed = _shareable(request, match_id)
    if not allowed:
        return Status(403, NOT_YOURS)
    link = watch.current(match)
    return Status(200, WatchLinkOut(token=link.token if link else None))


@api.post(
    '/matches/{match_id}/watch-link', response={200: WatchLinkOut, 401: ErrorOut, 403: ErrorOut, 404: ErrorOut},
    tags=['watch'], operation_id='watch_link_create',
)
def create_watch_link(request, match_id: int):
    """Share the match. Answers with the existing link when there is one."""
    match, allowed = _shareable(request, match_id)
    if not allowed:
        return Status(403, NOT_YOURS)
    return Status(200, WatchLinkOut(token=watch.share(match).token))


@api.delete(
    '/matches/{match_id}/watch-link', response={204: None, 401: ErrorOut, 403: ErrorOut, 404: ErrorOut},
    tags=['watch'], operation_id='watch_link_delete',
)
def delete_watch_link(request, match_id: int):
    """Stop sharing. The old link never works again; sharing later makes a new one."""
    match, allowed = _shareable(request, match_id)
    if not allowed:
        return Status(403, NOT_YOURS)
    watch.stop(match)
    return Status(204, None)


@api.put(
    '/matches/{match_id}/watch-link/darts',
    response={204: None, 401: ErrorOut, 403: ErrorOut, 404: ErrorOut, 422: ErrorOut},
    tags=['watch'], operation_id='watch_darts',
)
def set_watch_darts(request, match_id: int, payload: WatchDartsIn):
    """The darts of the turn in progress, for watchers only. They do not count until the turn is recorded."""
    _, allowed = _shareable(request, match_id)
    if not allowed:
        return Status(403, NOT_YOURS)
    try:
        for dart in payload.darts:
            x01.validate_dart((dart.segment, dart.multiplier))
    except ValueError as error:
        return Status(422, ErrorOut(detail=str(error)))
    watch.set_darts(match_id, payload.turnNumber, [d.dict() for d in payload.darts])
    return Status(204, None)


@api.get(
    '/watch/{token}', auth=None, response={200: WatchOut, 204: None, 404: ErrorOut},
    tags=['watch'], operation_id='watch',
)
def watch_match(request, response: HttpResponse, token: str, since: str = ''):
    """The match behind a watch link; needs no account. 204 when nothing changed since version `since`."""
    response['Cache-Control'] = 'no-store'
    link = watch.find(token)
    if link is None:
        return Status(404, ErrorOut(detail='This link does not work any more.'))
    version = watch.version(link)
    if version == since:
        return Status(204, None)
    match = _match_response(link.match_id)
    match.createdById = None
    return Status(200, WatchOut(
        version=version, match=match, darts=watch.open_darts(link), awards=_awards_of(link.match_id, match.status),
    ))


# Statistics

def _stats_player(player_id):
    return get_object_or_404(Player, pk=player_id)


def _recent(rows):
    return [
        {
            'matchId': r['match_id'], 'playedAt': r['played_at'], 'avg': r['avg'], 'won': r['won'],
            'legsWon': r['legs_won'], 'opponentIds': r['opponent_ids'], 'scoreOnly': r.get('score_only', False),
        }
        for r in rows
    ]


@api.get(
    '/stats/players/{player_id}', response={200: PlayerStatsOut, 401: ErrorOut, 404: ErrorOut},
    tags=['stats'], operation_id='stats_player',
)
def player_stats(request, player_id: int, filters: Query[StatsFilter]):
    """X01 totals over finished matches, plus the last 20 matches. `from` and `to` bound the time a leg ended."""
    _stats_player(player_id)
    totals = stats.player_totals(player_id, filters.leagueId, filters.from_, filters.to)
    return Status(200, PlayerStatsOut(
        playerId=player_id, matchesPlayed=totals['matches_played'], matchesWon=totals['matches_won'],
        legsPlayed=totals['legs_played'], legsWon=totals['legs_won'], avg=totals['avg'],
        first9Avg=totals['first9_avg'], checkoutPct=totals['checkout_pct'],
        highestCheckout=totals['highest_checkout'], bestLeg=totals['best_leg'], count180=totals['count180'],
        count140=totals['count140'], count100=totals['count100'], highestTurn=totals['highest_turn'],
        busts=totals['busts'], darts=totals['darts'], scoreOnlyLegs=totals['score_only_legs'],
        recent=_recent(totals['recent']),
    ))


@api.get(
    '/stats/players/{player_id}/cricket', response={200: CricketStatsOut, 401: ErrorOut, 404: ErrorOut},
    tags=['stats'], operation_id='stats_player_cricket',
)
def player_cricket_stats(request, player_id: int, filters: Query[StatsFilter]):
    """Cricket totals over finished matches, plus the last 20 matches."""
    _stats_player(player_id)
    t = turnstats.cricket_totals(player_id, filters.leagueId, filters.from_, filters.to)
    return Status(200, CricketStatsOut(
        playerId=player_id, matchesPlayed=t['matches_played'], matchesWon=t['matches_won'],
        legsPlayed=t['legs_played'], legsWon=t['legs_won'], mpr=t['mpr'], bestLeg=t['best_leg'],
        bestTurn=t['best_turn'], count9=t['count9'], count5=t['count5'], marks=t['marks'], darts=t['darts'],
        recent=_recent(t['recent']),
    ))


@api.get(
    '/stats/players/{player_id}/atc', response={200: AtcStatsOut, 401: ErrorOut, 404: ErrorOut},
    tags=['stats'], operation_id='stats_player_atc',
)
def player_atc_stats(request, player_id: int, filters: Query[StatsFilter]):
    """Around the Clock totals over finished matches, the hit rate per number, and the last 20 matches."""
    _stats_player(player_id)
    t = turnstats.atc_totals(player_id, filters.leagueId, filters.from_, filters.to)
    return Status(200, AtcStatsOut(
        playerId=player_id, matchesPlayed=t['matches_played'], matchesWon=t['matches_won'],
        legsPlayed=t['legs_played'], legsWon=t['legs_won'], hitRate=t['hit_rate'], bestLeg=t['best_leg'],
        bestTurn=t['best_turn'], perfectTurns=t['perfect_turns'], hits=t['hits'], darts=t['darts'],
        numbers=[AtcNumberOut(**n) for n in t['numbers']], recent=_recent(t['recent']),
    ))


@api.get(
    '/stats/players/{player_id}/trend',
    response={200: list[TrendPointOut], 401: ErrorOut, 404: ErrorOut},
    tags=['stats'], operation_id='stats_player_trend',
)
def player_trend(
    request, player_id: int, filters: Query[StatsFilter],
    metric: Literal['avg', 'first9', 'checkoutPct', 'mpr', 'hitRate'] = 'avg',
    bucket: Literal['match', 'week', 'month'] = 'match',
):
    """One point per match, week or month, oldest first (at most the latest 200). `n` is the legs behind it.

    `mpr` is about Cricket, `hitRate` about Around the Clock, the others about X01.
    """
    _stats_player(player_id)
    period = (filters.leagueId, filters.from_, filters.to)
    if metric == 'mpr':
        points = turnstats.trend(Match.Mode.CRICKET, player_id, turnstats.marks_per_round, bucket, *period)
    elif metric == 'hitRate':
        points = turnstats.trend(Match.Mode.ATC, player_id, turnstats.hit_rate, bucket, *period)
    else:
        points = stats.trend(player_id, metric, bucket, *period)
    return Status(200, [TrendPointOut(**p) for p in points])


@api.get(
    '/stats/players/{player_id}/hits',
    response={200: list[FieldHitsOut], 401: ErrorOut, 404: ErrorOut},
    tags=['stats'], operation_id='stats_player_hits',
)
def player_hits(request, player_id: int, filters: Query[StatsFilter], mode: Literal['x01', 'cricket'] = 'x01'):
    """How often each field was hit, most first. Only darts entered one by one; a miss is segment 0."""
    _stats_player(player_id)
    hits = stats.field_hits(player_id, filters.leagueId, filters.from_, filters.to, mode)
    return Status(200, [FieldHitsOut(**h) for h in hits])


@api.get(
    '/stats/head-to-head', response={200: HeadToHeadOut, 400: ErrorOut, 401: ErrorOut, 404: ErrorOut},
    tags=['stats'], operation_id='stats_head_to_head',
)
def head_to_head(request, a: int, b: int, mode: Literal['x01', 'cricket', 'atc'] = 'x01'):
    """Finished matches both players threw in: matches and legs won by each, and each one's average there.

    In Cricket `avg` is marks per round, in Around the Clock the hit rate in percent.
    """
    if a == b:
        return Status(400, ErrorOut(detail='Pick two different players.'))
    if Player.objects.filter(pk__in=(a, b)).count() != 2:
        return Status(404, ErrorOut(detail='Not Found'))
    if mode == Match.Mode.CRICKET:
        result = turnstats.head_to_head(mode, a, b, turnstats.marks_per_round)
    elif mode == Match.Mode.ATC:
        result = turnstats.head_to_head(mode, a, b, turnstats.hit_rate)
    else:
        result = stats.head_to_head(a, b)

    def side(r):
        return HeadToHeadSideOut(
            playerId=r['player_id'], matchesWon=r['matches_won'], legsWon=r['legs_won'], avg=r['avg'],
        )
    return Status(200, HeadToHeadOut(matches=result['matches'], a=side(result['a']), b=side(result['b'])))
