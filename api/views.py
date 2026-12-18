from django.conf import settings
from django.contrib.auth import authenticate, login, logout
from django.middleware.csrf import CsrfViewMiddleware, get_token
from django.shortcuts import get_object_or_404
from ninja import NinjaAPI, Status
from ninja.security import django_auth

import dartboard
from api.schemas import (
    CsrfOut, ErrorOut, LeagueOut, LoginIn, MeOut, PlayerOut, PlayerPatchIn,
)
from api.serializers import league_out, me_out, player_out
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
    return me_out(request.user)


@api.patch(
    '/me/player', response={200: PlayerOut, 401: ErrorOut, 403: ErrorOut, 404: ErrorOut},
    tags=['me'], operation_id='me_player_update',
)
def update_my_player(request, payload: PlayerPatchIn):
    player = _current_player(request.user)
    if player is None:
        return Status(404, ErrorOut(detail='Not Found'))
    if 'nickname' in payload.model_fields_set:
        player.nickname = (payload.nickname or '').strip() or None
        player.save(update_fields=['nickname'])
    return Status(200, player_out(player))


# Players

@api.get('/players', response={200: list[PlayerOut], 401: ErrorOut}, tags=['players'], operation_id='players_list')
def list_players(request):
    players = Player.objects.select_related('user')
    return Status(200, [
        player_out(p) for p in sorted(players, key=lambda p: (str(p).casefold(), p.pk))
    ])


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
