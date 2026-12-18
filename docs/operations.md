# Backup & upgrades

## Backup

Everything lives in the `/data` volume: `dartboard.db`, `media/` (avatars) and `.secret_key`.
Use SQLite's online backup so you get a consistent copy while the app is running:

```bash
docker exec dartboard python -c "import sqlite3; s=sqlite3.connect('/data/dartboard.db'); d=sqlite3.connect('/data/backup.db'); s.backup(d)"
docker cp dartboard:/data/backup.db ./dartboard-$(date +%F).db
```

## Restore

```bash
docker compose stop dartboard
docker cp ./dartboard-2026-01-01.db dartboard:/data/dartboard.db
docker compose start dartboard
```

## Upgrade

```bash
docker compose pull
docker compose up -d
```

Migrations run automatically on start. Pin a major version tag (e.g. `:1`) if you want to
avoid breaking changes; they are always called out in the [changelog](changelog.md).

## Health check

`GET /healthz` returns `{"status": "ok", "version": "…"}` and is used by the image's
`HEALTHCHECK`, so `docker ps` shows the container as `healthy`.
