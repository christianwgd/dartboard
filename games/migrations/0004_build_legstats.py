"""Build the per-leg statistics for every finished leg that exists so far (also the migrated old matches)."""
from django.db import migrations

from games import legstats


def build(apps, schema_editor):
    models = legstats.Models(
        Leg=apps.get_model('games', 'Leg'), Turn=apps.get_model('games', 'Turn'),
        LegStat=apps.get_model('games', 'LegStat'),
    )
    legstats.rebuild(models)


class Migration(migrations.Migration):

    dependencies = [('games', '0003_legstat')]

    operations = [migrations.RunPython(build, migrations.RunPython.noop)]
