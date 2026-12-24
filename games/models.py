import secrets
import uuid

from django.conf import settings
from django.db import models
from django.db.models import Q
from django.utils import timezone
from django.utils.translation import gettext_lazy as _

from player.models import League, Player

MAX_SEATS = 8


class Match(models.Model):
    """A match of any game for 1 to 8 players. Rules are in ``mode`` and ``config``."""

    class Mode(models.TextChoices):
        X01 = 'x01', _('X01')
        CRICKET = 'cricket', _('Cricket')
        ATC = 'atc', _('Around the Clock')

    class Status(models.TextChoices):
        LIVE = 'live', _('Live')
        DONE = 'done', _('Finished')
        ABORTED = 'aborted', _('Aborted')

    class Meta:
        verbose_name = _('Match')
        verbose_name_plural = _('Matches')
        ordering = ['-created_at']
        indexes = [
            models.Index(fields=['league', 'status', '-created_at'], name='games_match_league_status_idx'),
        ]

    def __str__(self):
        when = timezone.localtime(self.created_at).strftime('%Y-%m-%d %H:%M')
        return f'{self.get_mode_display()} ({when})'

    league = models.ForeignKey(
        League, verbose_name=_('League'), on_delete=models.SET_NULL,
        null=True, blank=True, related_name='games',
        help_text=_('Leave empty for a friendly match.'),
    )
    mode = models.CharField(_('Game'), max_length=16, choices=Mode.choices, default=Mode.X01)
    config = models.JSONField(_('Rules'), default=dict, blank=True)
    status = models.CharField(_('Status'), max_length=8, choices=Status.choices, default=Status.LIVE)
    created_at = models.DateTimeField(_('Started'), default=timezone.now)
    finished_at = models.DateTimeField(_('Finished'), null=True, blank=True)
    winner = models.ForeignKey(
        Player, verbose_name=_('Winner'), on_delete=models.SET_NULL,
        null=True, blank=True, related_name='games_won',
    )
    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, verbose_name=_('Created by'), on_delete=models.SET_NULL,
        null=True, blank=True, related_name='created_games',
    )
    legacy_id = models.PositiveIntegerField(
        _('Old match number'), null=True, blank=True, unique=True, editable=False,
        help_text=_('Set on matches that were imported from version 1.0.0.'),
    )


class MatchPlayer(models.Model):
    """A player's seat in a match. The seat is also the throwing order."""

    class Meta:
        verbose_name = _('Match player')
        verbose_name_plural = _('Match players')
        ordering = ['match', 'seat']
        constraints = [
            models.UniqueConstraint(fields=['match', 'seat'], name='games_matchplayer_unique_seat'),
            models.UniqueConstraint(fields=['match', 'player'], name='games_matchplayer_unique_player'),
            models.CheckConstraint(
                condition=Q(seat__gte=0, seat__lt=MAX_SEATS), name='games_matchplayer_seat_range',
            ),
        ]
        indexes = [models.Index(fields=['player', 'match'], name='games_matchplayer_player_idx')]

    def __str__(self):
        return f'{self.seat + 1}. {self.player}'

    match = models.ForeignKey(Match, verbose_name=_('Match'), on_delete=models.CASCADE, related_name='players')
    player = models.ForeignKey(
        Player, verbose_name=_('Player'), on_delete=models.PROTECT, related_name='game_seats',
    )
    seat = models.PositiveSmallIntegerField(_('Seat'))
    legs_won = models.PositiveSmallIntegerField(_('Legs won'), default=0)
    sets_won = models.PositiveSmallIntegerField(_('Sets won'), default=0)


class Leg(models.Model):
    """One leg of a match. ``set_no`` is empty when the match is played without sets."""

    class Meta:
        verbose_name = _('Leg')
        verbose_name_plural = _('Legs')
        ordering = ['match', 'set_no', 'ord']
        constraints = [
            models.UniqueConstraint(fields=['match', 'set_no', 'ord'], name='games_leg_unique_ord'),
            # NULLs never collide in a unique constraint, so legs without sets need their own.
            models.UniqueConstraint(
                fields=['match', 'ord'], condition=Q(set_no__isnull=True), name='games_leg_unique_ord_no_sets',
            ),
        ]

    def __str__(self):
        if self.set_no is None:
            return f'{self.match} - {_("Leg")} {self.ord}'
        return f'{self.match} - {_("Set")} {self.set_no}, {_("Leg")} {self.ord}'

    match = models.ForeignKey(Match, verbose_name=_('Match'), on_delete=models.CASCADE, related_name='legs')
    set_no = models.PositiveSmallIntegerField(_('Set'), null=True, blank=True)
    ord = models.PositiveSmallIntegerField(_('No.'), default=1)
    starter_seat = models.PositiveSmallIntegerField(_('Starting seat'), default=0)
    winner = models.ForeignKey(
        Player, verbose_name=_('Winner'), on_delete=models.SET_NULL,
        null=True, blank=True, related_name='game_legs_won',
    )
    started_at = models.DateTimeField(_('Started'), default=timezone.now)
    ended_at = models.DateTimeField(_('Ended'), null=True, blank=True)
    darts_total = models.PositiveIntegerField(_('Darts thrown'), default=0)


class Turn(models.Model):
    """
    One turn (up to three darts) and the source of truth for scoring.

    In Cricket ``total`` is the points scored, ``marks`` the marks that counted and ``is_checkout`` the turn that
    won the leg. There is no remaining score (always 0); the state of the leg follows from its darts.

    In Around the Clock ``total`` is how many numbers the turn moved on, ``marks`` the darts that hit and
    ``remaining_after`` how many numbers are left.

    The primary key is a UUID that the client supplies, so a retried upload is recognised as the same turn.
    The default only serves the admin and server-side code.
    """

    class Meta:
        verbose_name = _('Turn')
        verbose_name_plural = _('Turns')
        ordering = ['leg', 'ord']
        constraints = [
            models.UniqueConstraint(fields=['leg', 'ord'], name='games_turn_unique_ord'),
            models.CheckConstraint(condition=Q(total__gte=0, total__lte=180), name='games_turn_total_range'),
            models.CheckConstraint(
                condition=Q(darts_used__gte=1, darts_used__lte=3), name='games_turn_darts_used_range',
            ),
        ]
        indexes = [models.Index(fields=['player', 'created_at'], name='games_turn_player_created_idx')]

    def __str__(self):
        return f'{self.leg} #{self.ord}: {self.total}'

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    leg = models.ForeignKey(Leg, verbose_name=_('Leg'), on_delete=models.CASCADE, related_name='turns')
    seat = models.PositiveSmallIntegerField(_('Seat'))
    player = models.ForeignKey(
        Player, verbose_name=_('Player'), on_delete=models.SET_NULL,
        null=True, blank=True, related_name='game_turns',
    )
    ord = models.PositiveSmallIntegerField(_('No.'))
    total = models.PositiveSmallIntegerField(_('Total'))
    remaining_after = models.PositiveSmallIntegerField(_('Remaining'))
    is_bust = models.BooleanField(_('Bust'), default=False)
    is_checkout = models.BooleanField(_('Checkout'), default=False)
    darts_used = models.PositiveSmallIntegerField(_('Darts used'), default=3)
    darts_at_double = models.PositiveSmallIntegerField(_('Darts at a double'), null=True, blank=True)
    marks = models.PositiveSmallIntegerField(_('Marks'), null=True, blank=True)
    legacy = models.BooleanField(_('Imported from old match'), default=False)
    created_at = models.DateTimeField(_('Created'), default=timezone.now)
    client_ts = models.DateTimeField(_('Client time'), null=True, blank=True)


class Dart(models.Model):
    """Optional per-dart detail of a turn. Segment 0 is a miss, 25 the bull (multiplier 1 = 25, 2 = 50)."""

    class Meta:
        verbose_name = _('Dart')
        verbose_name_plural = _('Darts')
        ordering = ['turn', 'idx']
        constraints = [
            models.UniqueConstraint(fields=['turn', 'idx'], name='games_dart_unique_idx'),
            models.CheckConstraint(condition=Q(idx__gte=1, idx__lte=3), name='games_dart_idx_range'),
            models.CheckConstraint(
                condition=(
                    Q(segment=0, multiplier=0)
                    | Q(segment__gte=1, segment__lte=20, multiplier__gte=1, multiplier__lte=3)
                    | Q(segment=25, multiplier__gte=1, multiplier__lte=2)
                ),
                name='games_dart_valid_combination',
            ),
        ]

    def __str__(self):
        if self.segment == 0:
            return str(_('Miss'))
        prefix = {1: '', 2: 'D', 3: 'T'}.get(self.multiplier, '?')
        if self.segment == 25:
            return 'DB' if self.multiplier == 2 else 'SB'
        return f'{prefix}{self.segment}'

    def save(self, *args, **kwargs):
        self.points = self.segment * self.multiplier
        update_fields = kwargs.get('update_fields')
        if update_fields is not None and 'points' not in update_fields:
            kwargs['update_fields'] = [*update_fields, 'points']
        super().save(*args, **kwargs)

    turn = models.ForeignKey(Turn, verbose_name=_('Turn'), on_delete=models.CASCADE, related_name='darts')
    idx = models.PositiveSmallIntegerField(_('Dart'))
    segment = models.PositiveSmallIntegerField(_('Segment'))
    multiplier = models.PositiveSmallIntegerField(_('Multiplier'))
    points = models.PositiveSmallIntegerField(_('Points'), default=0, editable=False)


def watch_token():
    return secrets.token_urlsafe(24)


class WatchLink(models.Model):
    """The public, read-only link to a match. See ``games.watch``."""

    class Meta:
        verbose_name = _('Watch link')
        verbose_name_plural = _('Watch links')

    def __str__(self):
        return str(self.match)

    token = models.CharField(max_length=64, unique=True, default=watch_token, editable=False)
    match = models.OneToOneField(Match, verbose_name=_('Match'), on_delete=models.CASCADE, related_name='watch_link')
    created_at = models.DateTimeField(_('Created'), default=timezone.now)
    # The turn in progress as [{segment, multiplier}], and how many turns the match had before it.
    darts = models.JSONField(default=list, blank=True, editable=False)
    darts_turn = models.PositiveIntegerField(default=0, editable=False)


class LegStat(models.Model):
    """
    What one player did in one finished leg. Written when the leg ends and rebuilt from the turns
    (``manage.py rebuild_legstats``); all statistics are aggregates over these rows. X01 only.
    """

    class Meta:
        verbose_name = _('Leg statistic')
        verbose_name_plural = _('Leg statistics')
        constraints = [models.UniqueConstraint(fields=['leg', 'player'], name='games_legstat_unique_player')]
        indexes = [
            models.Index(fields=['player', 'ended_at'], name='games_legstat_player_ended_idx'),
            models.Index(fields=['match', 'player'], name='games_legstat_match_player_idx'),
        ]

    def __str__(self):
        return f'{self.leg} - {self.player}'

    leg = models.ForeignKey(Leg, verbose_name=_('Leg'), on_delete=models.CASCADE, related_name='stats')
    match = models.ForeignKey(Match, verbose_name=_('Match'), on_delete=models.CASCADE, related_name='leg_stats')
    player = models.ForeignKey(Player, verbose_name=_('Player'), on_delete=models.CASCADE, related_name='leg_stats')
    ended_at = models.DateTimeField(_('Ended'))
    won = models.BooleanField(_('Won'), default=False)
    legacy = models.BooleanField(_('Imported from old match'), default=False)
    darts = models.PositiveSmallIntegerField(_('Darts thrown'), default=0)
    points = models.PositiveSmallIntegerField(_('Points scored'), default=0)
    first9_points = models.PositiveSmallIntegerField(_('First 9 points'), default=0)
    first9_darts = models.PositiveSmallIntegerField(_('First 9 darts'), default=0)
    c180 = models.PositiveSmallIntegerField(_('180s'), default=0)
    c140 = models.PositiveSmallIntegerField(_('140+ turns'), default=0)
    c100 = models.PositiveSmallIntegerField(_('100+ turns'), default=0)
    highest_turn = models.PositiveSmallIntegerField(_('Highest turn'), default=0)
    busts = models.PositiveSmallIntegerField(_('Busts'), default=0)
    checkout = models.PositiveSmallIntegerField(_('Checkout'), null=True, blank=True)
    double_darts = models.PositiveSmallIntegerField(_('Darts at a double'), default=0)
    double_hits = models.PositiveSmallIntegerField(_('Doubles hit'), default=0)


class TrainingSession(models.Model):
    """
    One finished training game of one player; the rules are in ``games.training``. It has nothing to do with
    matches, so practice never changes their statistics.

    The primary key is a UUID that the client supplies: a session is sent once it is finished, and sending it
    again changes nothing.
    """

    class Drill(models.TextChoices):
        BOBS27 = 'bobs27', _("Bob's 27")
        CHECKOUT = 'checkout', _('Checkout trainer')
        NUMBER = 'number', _('100 darts')

    class Meta:
        verbose_name = _('Training session')
        verbose_name_plural = _('Training sessions')
        ordering = ['-finished_at']
        indexes = [models.Index(fields=['player', '-finished_at'], name='games_training_player_idx')]

    def __str__(self):
        return f'{self.get_drill_display()} {self.variant} - {self.player}: {self.score}'

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    player = models.ForeignKey(
        Player, verbose_name=_('Player'), on_delete=models.CASCADE, related_name='training_sessions',
    )
    drill = models.CharField(_('Training game'), max_length=16, choices=Drill.choices)
    variant = models.CharField(_('Variant'), max_length=8, blank=True)
    config = models.JSONField(_('Rules'), default=dict, blank=True)
    darts = models.JSONField(_('Darts'), default=list)  # [segment, multiplier] in the order they were thrown
    score = models.PositiveSmallIntegerField(_('Score'))
    hits = models.PositiveSmallIntegerField(_('Hits'))
    finished_at = models.DateTimeField(_('Finished'), default=timezone.now)
    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, verbose_name=_('Created by'), on_delete=models.SET_NULL,
        null=True, blank=True, related_name='created_training_sessions',
    )
