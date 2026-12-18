"""
Drop the tables of the old match model, but only after proving that ``games`` holds a complete copy.

``games`` migration 0002 copied every old match, leg and turn into the ``games`` tables (and 0005 kept the link as
``legacy_id``). This migration compares both sides again, counts and the sum of all turn totals, and refuses to go on
when anything is missing: it raises before a single table is touched, so the old data stays where it was. The usual
fix is to restore the backup the container made before migrating (see docs/operations.md) and report the problem.
"""
from django.db import migrations
from django.db.models import Sum

# The copy stores no turn above 180 (the highest possible score), so the old sum is compared on the same terms.
MAX_TURN_TOTAL = 180


class LegacyCopyIncompleteError(RuntimeError):
    """The games tables do not contain everything the old match tables hold."""


def _checks(apps):
    OldMatch = apps.get_model('match', 'Match')
    OldLeg = apps.get_model('match', 'Leg')
    OldTurn = apps.get_model('match', 'Turn')
    Match = apps.get_model('games', 'Match')
    Leg = apps.get_model('games', 'Leg')
    Turn = apps.get_model('games', 'Turn')

    copied = Match.objects.filter(legacy_id__isnull=False)
    old_ids = set(OldMatch.objects.values_list('pk', flat=True))
    copied_ids = set(copied.values_list('legacy_id', flat=True))
    new_legs = Leg.objects.filter(match__legacy_id__isnull=False)
    new_turns = Turn.objects.filter(leg__match__legacy_id__isnull=False, legacy=True)

    old_sum = sum(
        min(t1 + t2 + t3, MAX_TURN_TOTAL)
        for t1, t2, t3 in OldTurn.objects.values_list('throw1', 'throw2', 'throw3').iterator()
    )
    new_sum = new_turns.aggregate(total=Sum('total'))['total'] or 0
    return [
        ('matches', OldMatch.objects.count(), copied.count()),
        ('old matches without a copy', 0, len(old_ids - copied_ids)),
        ('legs', OldLeg.objects.count(), new_legs.count()),
        ('turns', OldTurn.objects.count(), new_turns.count()),
        ('sum of turn totals', old_sum, new_sum),
        ('matches with a winner', OldMatch.objects.filter(winner__isnull=False).count(),
         copied.filter(winner__isnull=False).count()),
    ]


def verify_copy(apps, schema_editor):
    rows = _checks(apps)
    bad = [(name, old, new) for name, old, new in rows if old != new]
    if bad:
        details = '; '.join(f'{name}: old {old}, new {new}' for name, old, new in bad)
        msg = (
            'Refusing to drop the old match tables because the copy in the games tables is incomplete '
            f'({details}). Nothing was changed. Restore the backup in the data directory (backups/) if the '
            'database was damaged and report this problem.'
        )
        raise LegacyCopyIncompleteError(msg)


class Migration(migrations.Migration):

    dependencies = [
        ('match', '0008_remove_match_best_of_match_first_to'),
        ('games', '0005_legacy_id'),
    ]

    operations = [
        migrations.RunPython(verify_copy, migrations.RunPython.noop),
        migrations.DeleteModel(name='Turn'),
        migrations.DeleteModel(name='Leg'),
        migrations.DeleteModel(name='Match'),
    ]
