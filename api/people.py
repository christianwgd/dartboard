"""Managing players, leagues and accounts.

Everything that changes who is in the app lives here: adding players (with or without a way to sign in),
editing them, avatars, passwords, leagues and deleting matches. Permissions are enforced on the server;
the web app only hides what a user may not do. Passwords are never logged or returned.
"""
import secrets
from io import BytesIO

from avatar.models import Avatar
from django.contrib import auth
from django.contrib.auth.hashers import make_password
from django.contrib.auth.password_validation import validate_password
from django.core.exceptions import ValidationError
from django.core.files.base import ContentFile
from django.db import transaction
from django.shortcuts import get_object_or_404
from ninja import File, Status
from ninja.files import UploadedFile
from PIL import Image, ImageOps

from api.people_schemas import (
    LeagueCreateIn, LeagueUpdateIn, PasswordChangeIn, PlayerActiveIn, PlayerCreateIn, PlayerDetailOut,
    PlayerLoginIn, PlayerPasswordIn, PlayerUpdateIn,
)
from api.schemas import ComputerIn, ErrorOut, LeagueOut, MeOut, PlayerOut
from api.serializers import avatar_urls, display_name, league_out, me_out, player_out
from games.models import Match, MatchPlayer
from player.models import League, Player

User = auth.get_user_model()

# Ninja gives every router its own URL pattern per path, so a second router cannot add methods to a path
# that already exists (POST /players next to GET /players answers 405). The routes are therefore collected
# here and added to the API's own router by `register`.
_routes = []


def _route(method, path, **options):
    def decorator(func):
        _routes.append((method, path, options, func))
        return func
    return decorator


def register(api):
    for method, path, options, func in _routes:
        getattr(api, method)(path, **options)(func)

NAME_MAX = 150  # Django's limit for first name, last name and username
NICKNAME_MAX = 50
LEAGUE_NAME_MAX = 50
AVATAR_MAX_BYTES = 5 * 1024 * 1024
AVATAR_MAX_PIXELS = 40_000_000
AVATAR_SIZE = 512
AVATAR_FORMATS = {'JPEG', 'PNG', 'GIF', 'WEBP'}


class PeopleError(Exception):
    """A request that cannot be done; carries the HTTP status and a plain message."""

    def __init__(self, status, detail):
        super().__init__(detail)
        self.status = status
        self.detail = detail


def _fail(status, detail):
    raise PeopleError(status, detail)


def ensure_player(user):
    """The user's player; a user without one (e.g. the first superuser) gets one on the spot."""
    player = Player.objects.filter(user=user).select_related('user').first()
    if player is None:
        player = Player.objects.create(user=user)
    return player


# Validation

def _text(value, noun, *, required=False, maximum=NAME_MAX):
    text = (value or '').strip()
    if required and not text:
        _fail(400, f'Please enter a {noun}.')
    if len(text) > maximum:
        _fail(400, f'The {noun} can have at most {maximum} characters.')
    return text


def _check_password(password, user=None):
    if not password:
        _fail(400, 'Please enter a password.')
    try:
        validate_password(password, user=user)
    except ValidationError as error:
        _fail(400, ' '.join(error.messages))


def _check_username(username, exclude_pk=None):
    username = _text(username, 'username', required=True)
    try:
        User.username_validator(username)
    except ValidationError:
        _fail(400, 'The username may only contain letters, digits and @ . + - _ characters.')
    clash = User.objects.filter(username__iexact=username)
    if exclude_pk is not None:
        clash = clash.exclude(pk=exclude_pk)
    if clash.exists():
        _fail(400, 'This username is already taken.')
    return username


def _guest_username():
    while True:
        username = f'guest-{secrets.token_hex(5)}'
        if not User.objects.filter(username=username).exists():
            return username


# Permissions

def _has_login(user):
    return user.has_usable_password()


def _is_self(actor, player):
    return player.user_id == actor.pk


def _can_edit(actor, player):
    if actor.is_staff or _is_self(actor, player):
        return True
    target = player.user
    return not _has_login(target) and not target.is_staff


def _can_change_avatar(actor, player):
    return actor.is_staff or _is_self(actor, player)


def _can_remove(actor, player):
    """Deactivate and delete: staff only, never yourself and never a superuser."""
    return actor.is_staff and not _is_self(actor, player) and not player.user.is_superuser


def _can_set_login(actor, player):
    target = player.user
    return actor.is_staff and not _has_login(target) and not target.is_staff


def _can_set_password(actor, player):
    target = player.user
    return actor.is_staff and _has_login(target) and not target.is_superuser and not _is_self(actor, player)


def detail_out(actor, player, urls=None):
    user = player.user
    if urls is None:
        urls = avatar_urls([user])
    has_login = _has_login(user)
    return PlayerDetailOut(
        id=player.pk,
        nickname=player.nickname,
        displayName=display_name(player),
        avatarUrl=urls.get(user.pk),
        isActive=user.is_active,
        favouriteDouble=player.favourite_double,
        firstName=user.first_name,
        lastName=user.last_name,
        username=user.get_username() if has_login and (actor.is_staff or _is_self(actor, player)) else None,
        hasLogin=has_login,
        isSelf=_is_self(actor, player),
        canEdit=_can_edit(actor, player),
        canSetLogin=_can_set_login(actor, player),
        canSetPassword=_can_set_password(actor, player),
        canDeactivate=_can_remove(actor, player),
        canDelete=_can_remove(actor, player),
        canChangeAvatar=_can_change_avatar(actor, player),
    )


def _player_or_404(player_id):
    return get_object_or_404(Player.objects.select_related('user').filter(computer_average=None), pk=player_id)


def _require(allowed, detail='You are not allowed to do this.'):
    if not allowed:
        _fail(403, detail)


def _error_response(error):
    return Status(error.status, ErrorOut(detail=error.detail))


# Players

@_route(
    'post', '/players', response={201: PlayerDetailOut, 400: ErrorOut, 401: ErrorOut, 403: ErrorOut},
    tags=['players'], operation_id='players_create',
)
def create_player(request, payload: PlayerCreateIn):
    """Add a player. With `username` and `password` the player can sign in (staff only)."""
    try:
        first_name = _text(payload.firstName, 'first name', required=True)
        last_name = _text(payload.lastName, 'last name')
        nickname = _text(payload.nickname, 'nickname', maximum=NICKNAME_MAX)
        with_login = payload.username is not None or payload.password is not None
        if with_login:
            _require(request.user.is_staff, 'Only staff can add a player who can sign in.')
            username = _check_username(payload.username)
            _check_password(
                payload.password, User(username=username, first_name=first_name, last_name=last_name),
            )
        with transaction.atomic():
            if with_login:
                user = User.objects.create_user(
                    username=username, password=payload.password, first_name=first_name, last_name=last_name,
                )
            else:
                user = User(username=_guest_username(), first_name=first_name, last_name=last_name)
                user.set_unusable_password()
                user.save()
            player = Player.objects.create(user=user, nickname=nickname or None)
    except PeopleError as error:
        return _error_response(error)
    return Status(201, detail_out(request.user, player))


@_route(
    'post', '/computers', response={200: PlayerOut, 401: ErrorOut}, tags=['players'], operation_id='computers_create',
)
def create_computer(request, payload: ComputerIn):
    """The computer opponent with this three-dart average; it is added if there is none yet."""
    computers = Player.objects.select_related('user')
    with transaction.atomic():
        player = computers.filter(computer_average=payload.average).first()
        if player is None:
            user, _ = User.objects.get_or_create(
                username=f'computer-average-{payload.average}', defaults={'password': make_password(None)},
            )
            player, _ = Player.objects.update_or_create(
                user=user, defaults={'nickname': f'Computer {payload.average}', 'computer_average': payload.average},
            )
    return Status(200, player_out(player, {}))


@_route(
    'get', '/players/{player_id}/profile', response={200: PlayerDetailOut, 401: ErrorOut, 404: ErrorOut},
    tags=['players'], operation_id='players_profile',
)
def player_profile(request, player_id: int):
    """A player with account details and what you may do with them."""
    return Status(200, detail_out(request.user, _player_or_404(player_id)))


@_route(
    'patch', '/players/{player_id}',
    response={200: PlayerDetailOut, 400: ErrorOut, 401: ErrorOut, 403: ErrorOut, 404: ErrorOut},
    tags=['players'], operation_id='players_update',
)
def update_player(request, player_id: int, payload: PlayerUpdateIn):
    """Change names and the favourite double.

    Staff can edit anyone; everybody can edit themselves and players without sign-in.
    """
    player = _player_or_404(player_id)
    try:
        _require(_can_edit(request.user, player))
        sent = payload.model_fields_set
        user = player.user
        if 'firstName' in sent:
            user.first_name = _text(payload.firstName, 'first name', required=True)
        if 'lastName' in sent:
            user.last_name = _text(payload.lastName, 'last name')
        if 'nickname' in sent:
            player.nickname = _text(payload.nickname, 'nickname', maximum=NICKNAME_MAX) or None
        if 'favouriteDouble' in sent:
            if payload.favouriteDouble not in (None, 20, 16):
                _fail(400, 'The favourite double can be D20 or D16.')
            player.favourite_double = payload.favouriteDouble
    except PeopleError as error:
        return _error_response(error)
    with transaction.atomic():
        user.save(update_fields=['first_name', 'last_name'])
        player.save(update_fields=['nickname', 'favourite_double'])
    return Status(200, detail_out(request.user, player))


@_route(
    'post', '/players/{player_id}/login',
    response={200: PlayerDetailOut, 400: ErrorOut, 401: ErrorOut, 403: ErrorOut, 404: ErrorOut},
    tags=['players'], operation_id='players_login_set',
)
def set_player_login(request, player_id: int, payload: PlayerLoginIn):
    """Let a player without sign-in sign in from now on (staff only)."""
    player = _player_or_404(player_id)
    user = player.user
    try:
        _require(request.user.is_staff, 'Only staff can give a player a sign-in.')
        if _has_login(user):
            _fail(400, 'This player can already sign in.')
        _require(_can_set_login(request.user, player))
        username = _check_username(payload.username, exclude_pk=user.pk)
        _check_password(payload.password, User(username=username, first_name=user.first_name, last_name=user.last_name))
    except PeopleError as error:
        return _error_response(error)
    user.username = username
    user.set_password(payload.password)
    user.save(update_fields=['username', 'password'])
    return Status(200, detail_out(request.user, player))


@_route(
    'put', '/players/{player_id}/password',
    response={200: PlayerDetailOut, 400: ErrorOut, 401: ErrorOut, 403: ErrorOut, 404: ErrorOut},
    tags=['players'], operation_id='players_password_set',
)
def set_player_password(request, player_id: int, payload: PlayerPasswordIn):
    """Set a new password for another player (staff only, never for a superuser)."""
    player = _player_or_404(player_id)
    user = player.user
    try:
        _require(request.user.is_staff, 'Only staff can set a password for someone else.')
        if _is_self(request.user, player):
            _fail(403, 'Use "Change password" for your own account.')
        if user.is_superuser:
            _fail(403, 'The password of an administrator can only be changed by that administrator.')
        if not _has_login(user):
            _fail(400, 'This player cannot sign in yet. Give them a username and password first.')
        _check_password(payload.password, user)
    except PeopleError as error:
        return _error_response(error)
    user.set_password(payload.password)
    user.save(update_fields=['password'])
    return Status(200, detail_out(request.user, player))


@_route(
    'put', '/players/{player_id}/active',
    response={200: PlayerDetailOut, 400: ErrorOut, 401: ErrorOut, 403: ErrorOut, 404: ErrorOut},
    tags=['players'], operation_id='players_active_set',
)
def set_player_active(request, player_id: int, payload: PlayerActiveIn):
    """Deactivate or reactivate a player (staff only). Their matches and statistics stay."""
    player = _player_or_404(player_id)
    try:
        _require(request.user.is_staff, 'Only staff can deactivate players.')
        if _is_self(request.user, player):
            _fail(403, 'You cannot deactivate yourself.')
        _require(_can_remove(request.user, player), 'An administrator cannot be deactivated here.')
        if payload.isActive is None:
            _fail(400, 'Please say whether the player is active.')
    except PeopleError as error:
        return _error_response(error)
    player.user.is_active = payload.isActive
    player.user.save(update_fields=['is_active'])
    return Status(200, detail_out(request.user, player))


@_route(
    'delete', '/players/{player_id}',
    response={204: None, 401: ErrorOut, 403: ErrorOut, 404: ErrorOut, 409: ErrorOut},
    tags=['players'], operation_id='players_delete',
)
def delete_player(request, player_id: int):
    """Delete a player who has no matches (staff only)."""
    player = _player_or_404(player_id)
    try:
        _require(request.user.is_staff, 'Only staff can delete players.')
        if _is_self(request.user, player):
            _fail(403, 'You cannot delete yourself.')
        _require(_can_remove(request.user, player), 'An administrator cannot be deleted here.')
        if MatchPlayer.objects.filter(player=player).exists():
            _fail(409, 'This player has played matches and cannot be deleted. Deactivate them instead.')
    except PeopleError as error:
        return _error_response(error)
    player.user.delete()  # removes the player, avatar and league memberships with it
    return Status(204, None)


# Avatars

def _avatar_png(upload):
    """Decode and re-encode the upload as a small PNG, or raise a 400 for anything that is not an image."""
    if upload is None:
        _fail(400, 'Please choose an image.')
    if upload.size > AVATAR_MAX_BYTES:
        _fail(400, 'The image is larger than 5 MB.')
    data = upload.read(AVATAR_MAX_BYTES + 1)
    problem = 'This file is not a usable image. Use a JPEG, PNG, GIF or WebP picture.'
    try:
        with Image.open(BytesIO(data)) as image:
            if image.format not in AVATAR_FORMATS:
                _fail(400, problem)
            if image.width * image.height > AVATAR_MAX_PIXELS:
                _fail(400, 'The image has too many pixels. Use a smaller picture.')
            image.load()
            picture = ImageOps.exif_transpose(image)
            picture.thumbnail((AVATAR_SIZE, AVATAR_SIZE))
            picture = picture.convert('RGBA' if picture.mode in {'RGBA', 'LA', 'P', 'PA'} else 'RGB')
            out = BytesIO()
            picture.save(out, 'PNG')
    except (OSError, ValueError, SyntaxError, Image.DecompressionBombError):
        _fail(400, problem)
    return out.getvalue()


@_route(
    'post', '/players/{player_id}/avatar',
    response={200: PlayerDetailOut, 400: ErrorOut, 401: ErrorOut, 403: ErrorOut, 404: ErrorOut},
    tags=['players'], operation_id='players_avatar_set',
)
def set_player_avatar(request, player_id: int, file: UploadedFile = File(None)):  # noqa: B008
    """Upload a picture (multipart field `file`, JPEG, PNG, GIF or WebP, up to 5 MB)."""
    player = _player_or_404(player_id)
    try:
        _require(_can_change_avatar(request.user, player))
        png = _avatar_png(file)
    except PeopleError as error:
        return _error_response(error)
    with transaction.atomic():
        Avatar.objects.filter(user=player.user).delete()
        avatar = Avatar(user=player.user, primary=True)
        # A new name per upload, so browsers never show the old picture from their cache.
        avatar.avatar.save(f'{secrets.token_hex(8)}.png', ContentFile(png), save=False)
        avatar.save()
    return Status(200, detail_out(request.user, player))


@_route(
    'delete', '/players/{player_id}/avatar',
    response={200: PlayerDetailOut, 401: ErrorOut, 403: ErrorOut, 404: ErrorOut},
    tags=['players'], operation_id='players_avatar_remove',
)
def remove_player_avatar(request, player_id: int):
    player = _player_or_404(player_id)
    if not _can_change_avatar(request.user, player):
        return Status(403, ErrorOut(detail='You are not allowed to do this.'))
    for avatar in Avatar.objects.filter(user=player.user):
        avatar.delete()
    return Status(200, detail_out(request.user, player))


# Own account

@_route(
    'post', '/me/password', response={200: MeOut, 400: ErrorOut, 401: ErrorOut, 403: ErrorOut},
    tags=['me'], operation_id='me_password_change',
)
def change_my_password(request, payload: PasswordChangeIn):
    """Change your own password. Needs the current one; you stay signed in."""
    from django.contrib.auth import update_session_auth_hash  # noqa: PLC0415

    user = request.user
    try:
        if not user.check_password(payload.currentPassword or ''):
            _fail(400, 'The current password is wrong.')
        _check_password(payload.newPassword, user)
        if payload.newPassword == payload.currentPassword:
            _fail(400, 'The new password must differ from the current one.')
    except PeopleError as error:
        return _error_response(error)
    user.set_password(payload.newPassword)
    user.save(update_fields=['password'])
    update_session_auth_hash(request, user)
    return Status(200, me_out(user))


# Leagues

def _players_by_ids(ids):
    ids = list(dict.fromkeys(ids))
    players = list(Player.objects.filter(pk__in=ids, computer_average=None))
    if len(players) != len(ids):
        _fail(400, 'Unknown player.')
    return players


def _league_name(name):
    return _text(name, 'league name', required=True, maximum=LEAGUE_NAME_MAX)


def _can_manage(user, league):
    return user.is_staff or league.managers.filter(user=user).exists()


def _league_response(request, league, status=200):
    league = League.objects.prefetch_related('players', 'managers').get(pk=league.pk)
    return Status(status, league_out(league, Player.objects.filter(user=request.user).first()))


@_route(
    'post', '/leagues', response={201: LeagueOut, 400: ErrorOut, 401: ErrorOut},
    tags=['leagues'], operation_id='leagues_create',
)
def create_league(request, payload: LeagueCreateIn):
    """Create a league. You become its manager and a member."""
    try:
        name = _league_name(payload.name)
        members = _players_by_ids(payload.playerIds or [])
        managers = _players_by_ids(payload.managerIds or [])
    except PeopleError as error:
        return _error_response(error)
    me = ensure_player(request.user)
    with transaction.atomic():
        league = League.objects.create(name=name)
        league.managers.set({me, *managers})
        league.players.set({me, *managers, *members})
    return _league_response(request, league, 201)


@_route(
    'patch', '/leagues/{league_id}',
    response={200: LeagueOut, 400: ErrorOut, 401: ErrorOut, 403: ErrorOut, 404: ErrorOut},
    tags=['leagues'], operation_id='leagues_update',
)
def update_league(request, league_id: int, payload: LeagueUpdateIn):
    """Rename a league and set its members and managers (league managers and staff)."""
    league = get_object_or_404(League, pk=league_id)
    try:
        _require(_can_manage(request.user, league))
        sent = payload.model_fields_set
        name = _league_name(payload.name) if 'name' in sent else None
        members = _players_by_ids(payload.playerIds or []) if 'playerIds' in sent else None
        managers = _players_by_ids(payload.managerIds or []) if 'managerIds' in sent else None
        if managers is not None and not managers:
            _fail(400, 'A league needs at least one manager.')
    except PeopleError as error:
        return _error_response(error)
    with transaction.atomic():
        if name is not None:
            league.name = name
            league.save(update_fields=['name'])
        if managers is not None:
            league.managers.set(managers)
        if members is not None:
            league.players.set(members)
        # Managers are always members.
        league.players.add(*league.managers.all())
    return _league_response(request, league)


@_route(
    'delete', '/leagues/{league_id}', response={204: None, 401: ErrorOut, 403: ErrorOut, 404: ErrorOut},
    tags=['leagues'], operation_id='leagues_delete',
)
def delete_league(request, league_id: int):
    """Delete a league. Its matches stay as quick-play matches."""
    league = get_object_or_404(League, pk=league_id)
    if not _can_manage(request.user, league):
        return Status(403, ErrorOut(detail='You are not allowed to do this.'))
    league.delete()
    return Status(204, None)


# Matches

@_route(
    'delete', '/matches/{match_id}', response={204: None, 401: ErrorOut, 403: ErrorOut, 404: ErrorOut},
    tags=['matches'], operation_id='matches_delete',
)
def delete_match(request, match_id: int):
    """Delete a mistaken match (staff or the user who started it)."""
    match = get_object_or_404(Match, pk=match_id)
    if not (request.user.is_staff or match.created_by_id == request.user.pk):
        return Status(403, ErrorOut(detail='Only the person who started the match or staff can delete it.'))
    match.delete()
    return Status(204, None)
