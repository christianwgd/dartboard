from django.core.management.base import BaseCommand

from games import legstats


class Command(BaseCommand):
    help = 'Rebuild every per-leg statistic from the stored turns. Safe to run again.'

    def handle(self, *args, **options):
        count = legstats.rebuild()
        self.stdout.write(self.style.SUCCESS(f'Rebuilt {count} leg statistics.'))
