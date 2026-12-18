from avatar.models import Avatar

from api.schemas import LeagueOut, MeOut, PlayerOut


def avatar_url(user):
    """URL of the uploaded avatar (no Gravatar fallback), or None."""
    avatar = Avatar.objects.filter(user=user, primary=True).first()
    return avatar.avatar_url(80) if avatar else None


def player_out(player):
    return PlayerOut(
        id=player.pk,
        nickname=player.nickname,
        displayName=str(player),
        avatarUrl=avatar_url(player.user),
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
