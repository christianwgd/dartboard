from avatar.models import Avatar
from django.db.models import Prefetch

from api.schemas import (
    AchievementHolderOut, AchievementOut, AtcMatchConfig, AwardOut, CricketMatchConfig, Dart, LeagueOut, LegOut,
    MatchConfig, MatchLeagueOut, MatchOut, MatchPlayerOut, MatchSummaryOut, MeOut, PlayerOut, TurnOut,
)
from games import services
from games.achievements import MEDALS
from games.models import Leg, Match, MatchPlayer, Turn
from player.models import Player


def avatar_urls(users):
    """Avatar URLs (uploaded only, no Gravatar fallback) by user id, from a single query."""
    ids = {u.pk for u in users}
    if not ids:
        return {}
    return {
        a.user_id: a.avatar_url(80)
        for a in Avatar.objects.filter(user_id__in=ids, primary=True)
    }


def display_name(player):
    """Nickname, else first name, else username."""
    user = player.user
    return player.nickname or user.first_name or user.get_username()


def player_out(player, urls=None):
    if urls is None:
        urls = avatar_urls([player.user])
    return PlayerOut(
        id=player.pk,
        nickname=player.nickname,
        displayName=display_name(player),
        avatarUrl=urls.get(player.user_id),
        isActive=player.user.is_active,
        favouriteDouble=player.favourite_double,
        computerAverage=player.computer_average,
    )


def me_out(user):
    player = getattr(user, 'player', None)
    return MeOut(
        id=user.pk,
        username=user.get_username(),
        firstName=user.first_name,
        lastName=user.last_name,
        isStaff=user.is_staff,
        player=player_out(player) if player else None,
    )


def awards_out(results, awards):
    players = Player.objects.select_related('user').in_bulk({a.player_id for a in awards})
    urls = avatar_urls(p.user for p in players.values())
    return [AwardOut(
        playerId=a.player_id, displayName=display_name(players[a.player_id]),
        avatarUrl=urls.get(players[a.player_id].user_id),
        key=a.medal.key, name=a.medal.name, glyph=a.medal.glyph, group=a.medal.group,
        text=a.medal.text(a.medal.goals[a.level - 1]),
        level=a.level, levels=len(a.medal.goals), holders=results.holders[a.medal.key], at=a.at, matchId=a.match_id,
    ) for a in awards if a.player_id in players]


def achievements_out(results, player_id):
    mine = results.of_player(player_id)
    out = []
    for medal in MEDALS:
        standing = mine.get(medal.key)
        earned = standing.earned if standing else []
        holders = [
            AchievementHolderOut(playerId=pk, level=len(all_of[medal.key].earned))
            for pk, all_of in results.standings.items() if all_of[medal.key].earned
        ]
        out.append(AchievementOut(
            key=medal.key, name=medal.name, glyph=medal.glyph, group=medal.group, kind=medal.kind,
            goals=list(medal.goals), texts=[medal.text(goal) for goal in medal.goals],
            level=len(earned), value=standing.value if standing else None, earned=[e.at for e in earned],
            matchId=earned[-1].match_id if earned else None,
            holders=sorted(holders, key=lambda h: (-h.level, h.playerId)),
        ))
    return out


def league_out(league, current_player):
    players = list(league.players.all())
    managers = list(league.managers.all())
    return LeagueOut(
        id=league.pk,
        name=league.name,
        playerIds=sorted(p.pk for p in players),
        managerIds=sorted(p.pk for p in managers),
        isManager=current_player is not None and any(m.pk == current_player.pk for m in managers),
    )


# Matches

def summary_queryset(queryset=None):
    queryset = Match.objects.all() if queryset is None else queryset
    return queryset.select_related('league').prefetch_related(
        Prefetch('players', MatchPlayer.objects.select_related('player__user').order_by('seat')),
    )


def detail_queryset(queryset=None):
    return summary_queryset(queryset).prefetch_related(
        Prefetch('legs', Leg.objects.order_by('pk').prefetch_related(
            Prefetch('turns', Turn.objects.order_by('ord').prefetch_related('darts')),
        )),
    )


def config_out(match):
    config = services.config_of(match)
    if match.mode == Match.Mode.ATC:
        return AtcMatchConfig(
            advance=config.advance, bull=config.bull, legsToWin=config.legs_to_win, setsToWin=config.sets_to_win,
        )
    if match.mode == Match.Mode.CRICKET:
        return CricketMatchConfig(
            scoring=config.scoring, legsToWin=config.legs_to_win, setsToWin=config.sets_to_win,
        )
    return MatchConfig(
        start=config.start, inRule=config.in_rule, outRule=config.out_rule,
        legsToWin=config.legs_to_win, setsToWin=config.sets_to_win,
    )


def _summary_fields(match, urls):
    league = match.league
    return {
        'id': match.pk,
        'mode': match.mode,
        'config': config_out(match),
        'status': match.status,
        'league': MatchLeagueOut(id=league.pk, name=league.name) if league else None,
        'createdAt': match.created_at,
        'finishedAt': match.finished_at,
        'winnerPlayerId': match.winner_id,
        'createdById': match.created_by_id,
        'players': [
            MatchPlayerOut(
                seat=mp.seat, playerId=mp.player_id, displayName=display_name(mp.player),
                avatarUrl=urls.get(mp.player.user_id), legsWon=mp.legs_won, setsWon=mp.sets_won,
                favouriteDouble=mp.player.favourite_double, computerAverage=mp.player.computer_average,
            )
            for mp in match.players.all()
        ],
    }


def _match_urls(matches):
    return avatar_urls(mp.player.user for m in matches for mp in m.players.all())


def match_summaries_out(matches):
    """Summaries for a list of matches loaded with ``summary_queryset``; one avatar query in total."""
    urls = _match_urls(matches)
    return [MatchSummaryOut(**_summary_fields(m, urls)) for m in matches]


def match_out(match):
    """Full match; ``match`` must come from ``detail_queryset`` so nothing is queried per leg or turn."""
    winners = {mp.player_id: mp.seat for mp in match.players.all()}
    legs = []
    for index, leg in enumerate(match.legs.all()):
        turns = [
            TurnOut(
                id=t.pk, seat=t.seat, ord=t.ord, total=t.total, remainingAfter=t.remaining_after,
                isBust=t.is_bust, isCheckout=t.is_checkout, marks=t.marks, dartsUsed=t.darts_used,
                darts=[Dart(segment=d.segment, multiplier=d.multiplier) for d in t.darts.all()],
            )
            for t in leg.turns.all()
        ]
        legs.append(LegOut(
            id=leg.pk, index=index, setNo=leg.set_no, ord=leg.ord, starterSeat=leg.starter_seat,
            winnerSeat=winners.get(leg.winner_id), turns=turns,
        ))
    return MatchOut(**_summary_fields(match, _match_urls([match])), legs=legs)
