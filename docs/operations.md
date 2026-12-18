# Backup & upgrades

## Backup

Everything lives in the `/data` volume: `dartboard.db`, `media/` (avatars) and `.secret_key`.
Use SQLite's online backup so you get a consistent copy while the app is running:

```bash
docker exec dartboard python -c "import sqlite3; s=sqlite3.connect('/data/dartboard.db'); d=sqlite3.connect('/data/backup.db'); s.backup(d)"
docker cp dartboard:/data/backup.db ./dartboard-$(date +%F).db
```

### Automatic backup before upgrades

Before applying migrations the container checks whether the database has unapplied ones
(`manage.py migrate --check`). If it does and `dartboard.db` already exists, it writes a consistent copy
(SQLite online backup) to `/data/backups/dartboard-<UTC timestamp>.db` and keeps only the newest 5 of them.
A fresh install has nothing to back up and an up-to-date database creates no new file.

To restore one, stop the container and copy the file over `/data/dartboard.db` as described below.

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

### Moving existing matches

Version 1.0.0 stored matches in its own tables. The first start of a newer image moves them:

1. Before it migrates, the container saves a copy of the database to `/data/backups/dartboard-<time>.db` (the
   newest five are kept).
2. Every old match, leg and turn is copied into the new match model. Old turns keep their total and are marked as
   imported; the remaining score, bust and checkout flags are recomputed. A player that was deleted earlier is
   replaced by a placeholder user called `deleted-player`, which cannot log in. Anything odd in the old data is
   copied anyway and logged as a warning.
3. The last migration compares both sides (number of matches, legs and turns, and the sum of all turn totals).
   Only when everything arrived does it delete the old tables. If anything differs it stops with an error that
   names the numbers, the old tables stay untouched and the container does not start.

The old matches show up in the app like any other match. To go back (or after a failed upgrade), stop the
container, put the backup in place of the database and start the old image:

```bash
docker compose stop
docker run --rm -v dartboard-data:/data alpine sh -c \
  'cp /data/backups/dartboard-<time>.db /data/dartboard.db && rm -f /data/dartboard.db-wal /data/dartboard.db-shm'
```

Use the volume name from your compose file, and pick the newest backup from before the upgrade (`ls /data/backups`).

## Health check

`GET /healthz` returns `{"status": "ok", "version": "…"}` and is used by the image's
`HEALTHCHECK`, so `docker ps` shows the container as `healthy`.
