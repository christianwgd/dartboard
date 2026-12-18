import json
from pathlib import Path

from django.conf import settings
from django.core.management.base import BaseCommand

from api.views import api

DEFAULT_PATH = Path(settings.BASE_DIR) / 'shared' / 'openapi.json'


# Python 3.13 renamed the reason phrase of 422; pin it so the file is the same on every Python version.
REASON_PHRASES = {'422': 'Unprocessable Content'}


def _pin_reason_phrases(schema):
    for operation in (op for path in schema.get('paths', {}).values() for op in path.values()):
        for status, response in operation.get('responses', {}).items():
            if str(status) in REASON_PHRASES and response.get('description', '').startswith('Unprocessable'):
                response['description'] = REASON_PHRASES[str(status)]
    return schema


def render_schema():
    """The OpenAPI schema as a stable, diff-friendly JSON string."""
    schema = _pin_reason_phrases(api.get_openapi_schema())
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
