from django.core.management.base import BaseCommand, CommandError
from django.db.models import Sum

from games import models as new
from match import models as old


def _sum_old_turns():
    return sum(
        row['throw1'] + row['throw2'] + row['throw3']
        for row in old.Turn.objects.values('throw1', 'throw2', 'throw3').iterator()
    )


class Command(BaseCommand):
    help = 'Compare the old match tables with the games tables copied from them and fail on any mismatch.'

    def handle(self, *args, **options):
        migrated = new.Match.objects.exclude(legacy_match__isnull=True)
        rows = [
            ('matches', old.Match.objects.count(), migrated.count()),
            ('legs', old.Leg.objects.count(), new.Leg.objects.filter(match__in=migrated).count()),
            ('turns', old.Turn.objects.count(), new.Turn.objects.filter(legacy=True).count()),
            ('turn totals', _sum_old_turns(),
             new.Turn.objects.filter(legacy=True).aggregate(s=Sum('total'))['s'] or 0),
            ('decided matches', old.Match.objects.filter(winner__isnull=False).count(),
             migrated.filter(winner__isnull=False).count()),
            ('legs with a winner', old.Leg.objects.filter(winner__isnull=False).count(),
             new.Leg.objects.filter(match__in=migrated, winner__isnull=False).count()),
        ]
        bad = 0
        self.stdout.write(f'{"table":<20}{"old":>10}{"new":>10}')
        for name, before, after in rows:
            flag = '' if before == after else '  MISMATCH'
            bad += before != after
            self.stdout.write(f'{name:<20}{before:>10}{after:>10}{flag}')
        if bad:
            msg = f'{bad} mismatch(es) between the old and the new tables'
            raise CommandError(msg)
        self.stdout.write(self.style.SUCCESS('Old and new data match.'))
