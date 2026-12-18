# Local setup

Requires Python 3.11+ and [uv](https://docs.astral.sh/uv/) (or plain `pip`).

```bash
uv venv && source .venv/bin/activate
uv pip install -r requirements.txt -r test-requirements.txt
python manage.py migrate
python manage.py createsuperuser
python manage.py runserver
```

## Tests and linting

```bash
pytest
ruff check .
```

## Local preview in Docker

`compose.local.yml` builds the image from your working tree and runs it on port 8000
(reachable from other devices on your network, e.g. the tablet). Put admin credentials in a
gitignored `.env.local`:

```bash
printf 'DJANGO_SUPERUSER_USERNAME=admin\nDJANGO_SUPERUSER_PASSWORD=change-me\n' > .env.local
docker compose -f compose.local.yml up -d --build
```

## Documentation

```bash
uv pip install -r docs/requirements.txt
mkdocs serve
```
