from django.db import migrations, models

AVERAGES = {1: 25, 2: 35, 3: 45, 4: 60, 5: 75, 6: 95}


def levels_to_averages(apps, schema_editor):
    player_model = apps.get_model('player', 'Player')
    for level, average in AVERAGES.items():
        player_model.objects.filter(computer_average=level).update(computer_average=average)


class Migration(migrations.Migration):

    dependencies = [
        ('player', '0009_computer_level'),
    ]

    operations = [
        migrations.RenameField(model_name='player', old_name='computer_level', new_name='computer_average'),
        migrations.AlterField(
            model_name='player',
            name='computer_average',
            field=models.PositiveSmallIntegerField(blank=True, editable=False, help_text='The three-dart average a computer opponent plays at. Empty for people.', null=True, unique=True, verbose_name='Computer average'),
        ),
        migrations.RunPython(levels_to_averages, migrations.RunPython.noop, elidable=False),
    ]
