"""
Watch links: anyone who has the link can follow a match live, without an account and read-only.

A match has at most one link. It can be switched off at any time, ends a day after the match does, and
moves along when the match is started again as a rematch, so a screen next to the board keeps showing
the current match. The darts of the turn in progress live on the link: they are not part of the match
until the turn is confirmed, and they are only sent while somebody may be watching.
"""
import hashlib
from datetime import timedelta

from django.db import transaction
from django.utils import timezone

from games.models import Match, Turn, WatchLink

KEEP_AFTER_END = timedelta(hours=24)
# A match that nobody finishes must not stay public for good.
MAX_AGE = timedelta(days=7)


def may_share(user, match):
    """The people of the match decide who may watch: who started it, its players, and staff."""
    if user.is_staff or match.created_by_id == user.pk:
        return True
    return match.players.filter(player__user_id=user.pk).exists()


def is_open(link):
    now = timezone.now()
    if link.created_at < now - MAX_AGE:
        return False
    ended = link.match.finished_at
    return ended is None or ended >= now - KEEP_AFTER_END


def current(match):
    """The working link of a match, or None."""
    link = WatchLink.objects.filter(match=match).select_related('match').first()
    return link if link is not None and is_open(link) else None


@transaction.atomic
def share(match):
    """The link of the match, created if there is none. An expired one is replaced, never revived."""
    Match.objects.select_for_update().get(pk=match.pk)
    link = current(match)
    if link is None:
        stop(match)
        link = WatchLink.objects.create(match=match)
    return link


def stop(match):
    WatchLink.objects.filter(match=match).delete()


def follow_rematch(user, old_match_id, new_match):
    """Let the link of a match that is over show its rematch. Does nothing unless the user may share both."""
    old = Match.objects.filter(pk=old_match_id).exclude(status=Match.Status.LIVE).first()
    if old is None or not may_share(user, old):
        return
    link = current(old)
    if link is not None:
        link.match, link.darts, link.darts_turn, link.created_at = new_match, [], 0, timezone.now()
        link.save()


def set_darts(match_id, turn_number, darts):
    """Darts thrown so far in turn ``turn_number`` (turns before it in the match). Ignored without a link."""
    WatchLink.objects.filter(match_id=match_id).update(darts=darts, darts_turn=turn_number)


def find(token):
    link = WatchLink.objects.filter(token=token).select_related('match').first()
    return link if link is not None and is_open(link) else None


def version(link):
    """Changes whenever a watcher would see something new. Costs one indexed query."""
    last = Turn.objects.filter(leg__match_id=link.match_id).order_by('-leg_id', '-ord').values_list('pk').first()
    state = (link.match_id, link.match.status, last, link.darts, link.darts_turn)
    return hashlib.sha256(repr(state).encode()).hexdigest()[:16]


def open_darts(link):
    """The darts of the turn in progress, or none when they belong to a turn that is already recorded."""
    count = Turn.objects.filter(leg__match_id=link.match_id).count()
    live = link.match.status == Match.Status.LIVE
    return link.darts if live and link.darts_turn == count else []
