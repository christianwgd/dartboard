from typing import Optional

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
