# ruff: noqa: N815
"""Request and response schemas for managing players, leagues and accounts.

Request fields are optional on purpose: the handlers validate them and answer with a plain
``{"detail": "..."}`` message instead of the framework's validation error list.
"""
from typing import Literal, Optional

from ninja import Schema


class PlayerCreateIn(Schema):
    firstName: Optional[str] = None
    lastName: Optional[str] = None
    nickname: Optional[str] = None
    # Both together give the player a way to sign in (staff only).
    username: Optional[str] = None
    password: Optional[str] = None


class PlayerUpdateIn(Schema):
    firstName: Optional[str] = None
    lastName: Optional[str] = None
    nickname: Optional[str] = None
    favouriteDouble: Optional[int] = None  # 20, 16 or null


class PlayerLoginIn(Schema):
    username: Optional[str] = None
    password: Optional[str] = None


class PlayerPasswordIn(Schema):
    password: Optional[str] = None


class PlayerActiveIn(Schema):
    isActive: Optional[bool] = None


class PasswordChangeIn(Schema):
    currentPassword: Optional[str] = None
    newPassword: Optional[str] = None


class PlayerDetailOut(Schema):
    """A player with the account details and what the signed-in user may do with them."""

    id: int
    nickname: Optional[str] = None
    displayName: str
    avatarUrl: Optional[str] = None
    isActive: bool
    favouriteDouble: Optional[Literal[20, 16]] = None
    firstName: str
    lastName: str
    username: Optional[str] = None  # only shown for players who can sign in, to staff and to the player
    hasLogin: bool
    isSelf: bool
    canEdit: bool
    canSetLogin: bool
    canSetPassword: bool
    canDeactivate: bool
    canDelete: bool
    canChangeAvatar: bool


class LeagueCreateIn(Schema):
    name: Optional[str] = None
    playerIds: Optional[list[int]] = None
    managerIds: Optional[list[int]] = None


class LeagueUpdateIn(Schema):
    name: Optional[str] = None
    playerIds: Optional[list[int]] = None
    managerIds: Optional[list[int]] = None
