# Installation

Dartboard ships as a single Docker image for `linux/amd64` and `linux/arm64`
(so it also runs on a Raspberry Pi or a NAS).

## Docker Compose (recommended)

Create a `docker-compose.yml`:

```yaml
services:
  dartboard:
    image: ghcr.io/christianwgd/dartboard:latest
    restart: unless-stopped
    ports:
      - "8000:8000"
    volumes:
      - dartboard-data:/data
    environment:
      TZ: Europe/Berlin
      DJANGO_SUPERUSER_USERNAME: admin
      DJANGO_SUPERUSER_PASSWORD: change-me

volumes:
  dartboard-data:
```

```bash
docker compose up -d
```

Then open `http://<host>:8000` on your tablet and sign in. On an iPad, use Share → Add to Home Screen to start
Dartboard full screen like an app.

Sign in as the admin from the environment, then add the people who play on the **Players** tab. Friends who only
play need no account; give someone a username and password when they should sign in themselves. See
[Players and leagues](players.md).

## Docker CLI

```bash
docker run -d --name dartboard --restart unless-stopped \
  -p 8000:8000 -v dartboard-data:/data \
  -e DJANGO_SUPERUSER_USERNAME=admin -e DJANGO_SUPERUSER_PASSWORD=change-me \
  ghcr.io/christianwgd/dartboard:latest
```

## What happens on start

1. Database migrations are applied automatically.
2. If `DJANGO_SUPERUSER_USERNAME` and `DJANGO_SUPERUSER_PASSWORD` are set and the user does
   not exist yet, an admin account is created.
3. A secret key is generated once and stored in `/data/.secret_key` (unless you set
   `DJANGO_SECRET_KEY`).
4. Gunicorn serves the app on port `8000`; static files are served pre-compressed by WhiteNoise.

!!! tip "Change the admin password"
    After the first login, change the password on your **Profile** page. The environment
    variables are only used when the account does not exist yet.

## Image tags

| Tag | Meaning |
| --- | --- |
| `latest` | Most recent release |
| `1`, `1.2`, `1.2.3` | Pin to a major, minor or exact release |
| `edge` | Latest commit on `main` — may be unstable |

## Management commands

Any argument other than `serve` is passed to `manage.py`:

```bash
docker exec -it dartboard /entrypoint.sh createsuperuser
docker exec -it dartboard /entrypoint.sh changepassword admin
```
