"""
Copy every match of the old ``match`` app into the ``games`` app.

The old tables stay untouched. New matches point at their source through ``legacy_match``, which makes the copy
idempotent (already copied matches are skipped) and reversible (only rows with ``legacy_match`` are removed).
"""
# ruff: noqa: N806
import logging

from django.conf import settings
from django.contrib.auth.hashers import make_password
from django.db import migrations

from games import x01

logger = logging.getLogger('games.legacy')

BATCH_SIZE = 200
PLACEHOLDER_USERNAME = 'deleted-player'
OUT_RULES = {'SO': 'straight', 'DO': 'double'}


def placeholder_username(n):
    return PLACEHOLDER_USERNAME if n == 1 else f'{PLACEHOLDER_USERNAME}-{n}'


class _Placeholders:
    """Hands out stand-in players for seats whose real player was deleted (one per seat, never repeated)."""

    def __init__(self, apps):
        self.user_model = apps.get_model(*settings.AUTH_USER_MODEL.split('.'))
        self.player_model = apps.get_model('player', 'Player')
        self.cache = {}

    def get(self, n):
        if n not in self.cache:
            username = placeholder_username(n)
            user = self.user_model.objects.filter(username=username).first()
            if user is None:
                user = self.user_model.objects.create(username=username, password=make_password(None))
            player, _ = self.player_model.objects.get_or_create(user=user)
            self.cache[n] = player
        return self.cache[n]

    def take(self, used_player_ids):
        n = 1
        while self.get(n).pk in used_player_ids:
            n += 1
        return self.get(n)


def _unique_ords(rows, what):
    """Return ``rows`` (already ordered) paired with distinct ord values, renumbering clashes."""
    used = {r.ord for r in rows}
    seen = set()
    result = []
    spare = max(used, default=0)
    for row in rows:
        ord_ = row.ord
        if ord_ in seen:
            spare += 1
            logger.warning('%s: duplicate ord %s, renumbered to %s', what, ord_, spare)
            ord_ = spare
        seen.add(ord_)
        result.append((row, ord_))
    return result


def _seat_for(seat_of, position, turn, start):
    """Seat of the turn's player; turns of a deleted player fall back to strict alternation."""
    if turn.player_id in seat_of:
        return seat_of[turn.player_id]
    return (start + position) % 2


def _best_effort(remaining, config, total):
    """Remaining/bust/checkout for a total the strict rules refuse; never raises."""
    after = remaining - total
    if after < 0 or (after == 1 and config.out_rule != 'straight'):
        return remaining, True, False
    return after, False, after == 0


def _replay_leg(config, leg_ord, turn_rows, match_label):
    """Return ``[(seat, total, remaining_after, is_bust, is_checkout), ...]`` and the replayed winning seat."""
    remaining = {}
    out = []
    winner_seat = None
    for seat, raw_total in turn_rows:
        before = remaining.get(seat, config.start)
        total = min(raw_total, x01.MAX_TURN_TOTAL)
        if total != raw_total:
            logger.warning('%s leg %s: turn total %s above 180, stored as 180', match_label, leg_ord, raw_total)
        try:
            after, bust, checkout = x01.apply_turn(before, config, total=total)
        except ValueError as exc:
            logger.warning('%s leg %s: %s (total %s at %s); stored with best-effort values',
                           match_label, leg_ord, exc, total, before)
            after, bust, checkout = _best_effort(before, config, total)
        if winner_seat is not None and not bust:
            logger.warning('%s leg %s: turn after the leg was already won', match_label, leg_ord)
        remaining[seat] = after
        if checkout and winner_seat is None:
            winner_seat = seat
        out.append((seat, total, after, bust, checkout))
    return out, winner_seat


def _copy_match(apps, old, placeholders, create_turn_batch):
    New = apps.get_model('games', 'Match')
    MatchPlayer = apps.get_model('games', 'MatchPlayer')
    NewLeg = apps.get_model('games', 'Leg')
    NewTurn = apps.get_model('games', 'Turn')
    OldLeg = apps.get_model('match', 'Leg')
    OldTurn = apps.get_model('match', 'Turn')

    label = f'old match {old.pk}'
    config = x01.X01Config(
        start=int(old.typus), in_rule='straight', out_rule=OUT_RULES.get(old.out, 'double'),
        legs_to_win=max(old.first_to, 1),
    )
    if old.out not in OUT_RULES:
        logger.warning('%s: unknown out rule %r, treated as double out', label, old.out)

    # Seats 0 and 1; a deleted (NULL) player gets a placeholder, and nobody may sit twice.
    seat_players = []
    used = set()
    for original in (old.player1_id, old.player2_id):
        player_id = placeholders.take(used).pk if original is None or original in used else original
        used.add(player_id)
        seat_players.append(player_id)
    seat_of = {}
    for seat, player_id in enumerate(seat_players):
        seat_of.setdefault(player_id, seat)
    for seat, original in enumerate((old.player1_id, old.player2_id)):
        if original is not None:
            seat_of.setdefault(original, seat)
    # Players recorded on turns who are none of the two (should not happen): never matched to a seat.

    status = 'done' if old.winner_id else 'aborted'
    new = New.objects.create(
        league_id=old.league_id, mode='x01',
        config={'start': config.start, 'in_rule': config.in_rule, 'out_rule': config.out_rule,
                'legs_to_win': config.legs_to_win, 'sets_to_win': None},
        status=status, created_at=old.timestamp, finished_at=old.timestamp,
        winner_id=old.winner_id, legacy_match=old,
    )

    old_legs = list(OldLeg.objects.filter(match=old).order_by('ord', 'pk'))
    leg_wins = [0] * len(seat_players)
    turn_buffer = []
    for index, (old_leg, leg_ord) in enumerate(_unique_ords(old_legs, label)):
        old_turns = list(OldTurn.objects.filter(leg=old_leg).order_by('ord', 'pk'))
        fallback_start = x01.leg_starter(index, 2)

        first = old_turns[0] if old_turns else None
        starter = _seat_for(seat_of, 0, first, fallback_start) if first else fallback_start
        rows = [(_seat_for(seat_of, i, t, starter), t.throw1 + t.throw2 + t.throw3) for i, t in enumerate(old_turns)]
        replayed, replay_winner = _replay_leg(config, leg_ord, rows, label)

        stored_winner = old_leg.winner_id
        stored_seat = seat_of.get(stored_winner) if stored_winner is not None else None
        if stored_winner is not None and stored_seat is None:
            logger.warning('%s leg %s: winner is not a player of the match', label, leg_ord)
        if replay_winner != stored_seat:
            logger.warning('%s leg %s: replay winner seat %s differs from stored winner seat %s',
                           label, leg_ord, replay_winner, stored_seat)
        if stored_seat is not None:
            leg_wins[stored_seat] += 1

        leg = NewLeg.objects.create(
            match=new, set_no=None, ord=leg_ord, starter_seat=starter,
            winner_id=seat_players[stored_seat] if stored_seat is not None else None,
            started_at=old.timestamp, ended_at=old.timestamp if stored_seat is not None else None,
            darts_total=3 * len(old_turns),
        )
        for (_old_turn, turn_ord), (seat, total, after, bust, checkout) in zip(
            _unique_ords(old_turns, f'{label} leg {leg_ord}'), replayed, strict=True,
        ):
            turn_buffer.append(NewTurn(
                leg=leg, seat=seat, player_id=seat_players[seat], ord=turn_ord, total=total,
                remaining_after=after, is_bust=bust, is_checkout=checkout, darts_used=3,
                legacy=True, created_at=old.timestamp,
            ))
        if len(turn_buffer) >= BATCH_SIZE:
            create_turn_batch(NewTurn, turn_buffer)
            turn_buffer = []
    create_turn_batch(NewTurn, turn_buffer)

    MatchPlayer.objects.bulk_create([
        MatchPlayer(match=new, player_id=player_id, seat=seat, legs_won=leg_wins[seat])
        for seat, player_id in enumerate(seat_players)
    ])


def _bulk_turns(model, rows):
    if rows:
        model.objects.bulk_create(rows, batch_size=BATCH_SIZE)


def copy_legacy_matches(apps, schema_editor):
    OldMatch = apps.get_model('match', 'Match')
    NewMatch = apps.get_model('games', 'Match')
    placeholders = _Placeholders(apps)
    done = set(NewMatch.objects.exclude(legacy_match__isnull=True).values_list('legacy_match_id', flat=True))
    pending = OldMatch.objects.exclude(pk__in=done).order_by('pk')
    last_pk = 0
    while True:
        batch = list(pending.filter(pk__gt=last_pk)[:BATCH_SIZE])
        if not batch:
            break
        for old in batch:
            _copy_match(apps, old, placeholders, _bulk_turns)
        last_pk = batch[-1].pk


def remove_legacy_copies(apps, schema_editor):
    """Delete only what the forward step created: copied matches (cascading to legs and turns) and unused placeholders."""
    NewMatch = apps.get_model('games', 'Match')
    MatchPlayer = apps.get_model('games', 'MatchPlayer')
    Player = apps.get_model('player', 'Player')
    user_model = apps.get_model(*settings.AUTH_USER_MODEL.split('.'))
    NewMatch.objects.exclude(legacy_match__isnull=True).delete()
    names = [placeholder_username(n) for n in range(1, x01.MAX_SEATS + 1)]
    for player in Player.objects.filter(user__username__in=names):
        if not MatchPlayer.objects.filter(player=player).exists():
            user_id = player.user_id
            player.delete()
            user_model.objects.filter(pk=user_id).delete()


class Migration(migrations.Migration):

    dependencies = [
        ('games', '0001_initial'),
        ('match', '0008_remove_match_best_of_match_first_to'),
        ('player', '0007_alter_league_options_alter_player_options_and_more'),
        migrations.swappable_dependency(settings.AUTH_USER_MODEL),
    ]

    operations = [
        migrations.RunPython(copy_legacy_matches, remove_legacy_copies),
    ]
