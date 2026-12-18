"""
Turn the link to the old ``match.Match`` into a plain number.

The old tables are dropped by ``match`` migration 0009, which needs to know which new match came from which old one.
A foreign key would block that (and ``SET_NULL`` would silently erase the link), so the number is kept as an integer.
"""
from django.db import migrations, models
from django.db.models import F


def link_to_number(apps, schema_editor):
    Match = apps.get_model('games', 'Match')
    Match.objects.filter(legacy_match__isnull=False).update(legacy_id=F('legacy_match_id'))


def number_to_link(apps, schema_editor):
    """Restore the link where the old match still exists (after a reverse of match 0009 it does not)."""
    Match = apps.get_model('games', 'Match')
    OldMatch = apps.get_model('match', 'Match')
    existing = set(OldMatch.objects.values_list('pk', flat=True))
    for pk, legacy_id in Match.objects.filter(legacy_id__isnull=False).values_list('pk', 'legacy_id'):
        if legacy_id in existing:
            Match.objects.filter(pk=pk).update(legacy_match_id=legacy_id)


class Migration(migrations.Migration):

    dependencies = [
        ('games', '0004_build_legstats'),
    ]

    operations = [
        migrations.AddField(
            model_name='match',
            name='legacy_id',
            field=models.PositiveIntegerField(
                blank=True, editable=False, help_text='Set on matches that were imported from version 1.0.0.',
                null=True, unique=True, verbose_name='Old match number',
            ),
        ),
        migrations.RunPython(link_to_number, number_to_link),
        migrations.RemoveField(
            model_name='match',
            name='legacy_match',
        ),
    ]
