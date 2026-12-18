import json
from pathlib import Path

from django.conf import settings
from django.core.management.base import BaseCommand

from api.views import api

DEFAULT_PATH = Path(settings.BASE_DIR) / 'shared' / 'openapi.json'


def render_schema():
    """The OpenAPI schema as a stable, diff-friendly JSON string."""
    schema = api.get_openapi_schema()
    return json.dumps(schema, indent=2, sort_keys=True, ensure_ascii=False) + '\n'


class Command(BaseCommand):
    help = 'Write the OpenAPI schema (default: shared/openapi.json).'

    def add_arguments(self, parser):
        parser.add_argument('--output', default=str(DEFAULT_PATH), help='Target file.')

    def handle(self, *args, **options):
        target = Path(options['output'])
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_text(render_schema(), encoding='utf-8')
        self.stdout.write(f'Wrote {target}')
