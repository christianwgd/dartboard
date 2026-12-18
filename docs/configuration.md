# Configuration

All configuration happens through environment variables. The defaults in the Docker image
are chosen so that the container works without any of them.

| Variable | Default (image) | Description |
| --- | --- | --- |
| `DJANGO_SECRET_KEY` | generated, stored in `/data/.secret_key` | Cryptographic signing key. |
| `DJANGO_ALLOWED_HOSTS` | `*` | Comma-separated host names the app answers to. Restrict this if the app is reachable from the internet, e.g. `darts.example.com`. |
| `DJANGO_CSRF_TRUSTED_ORIGINS` | – | Comma-separated origins, required behind an HTTPS proxy, e.g. `https://darts.example.com`. |
| `DJANGO_BEHIND_PROXY` | `false` | Trust `X-Forwarded-Proto` / `X-Forwarded-Host` from a reverse proxy. |
| `DJANGO_DEBUG` | `false` | Never enable in production. |
| `DJANGO_SESSION_DAYS` | `90` | How many days a sign-in lasts. |
| `DJANGO_LOG_LEVEL` | `INFO` | Python log level. |
| `DJANGO_SUPERUSER_USERNAME` | – | Admin user created on first start. |
| `DJANGO_SUPERUSER_PASSWORD` | – | Password for that admin user. |
| `DJANGO_SUPERUSER_EMAIL` | – | Optional e-mail for that admin user. |
| `DARTBOARD_DATA_DIR` | `/data` | Where database, media and secret key live. |
| `DARTBOARD_DB_PATH` | `$DARTBOARD_DATA_DIR/dartboard.db` | SQLite database file. |
| `DARTBOARD_SERVE_MEDIA` | `true` | Serve uploaded avatars from the app itself. |
| `PORT` | `8000` | Port Gunicorn listens on inside the container. |
| `GUNICORN_WORKERS` | `2` | Number of worker processes (each with 4 threads). |
| `TZ` | `UTC` | Container time zone. |

## Appearance

The app follows the light or dark setting of the device by default. The sun, moon and
half-filled circle button in the top bar (or the Colours setting on the Profile page)
switches between Auto, Pub (dark) and Day (light). The choice is stored in the browser under
the same key the Django admin uses, so the admin and the app always look the same on one
device.

## Database

Dartboard uses SQLite in WAL mode. For a darts app with a handful of concurrent players this
is faster and simpler than a separate database server — and a backup is a single file.

## Running without Docker

You can also drop a `dartboard/localsettings.py` next to `settings.py`; it is executed after
the main settings and may override anything.
