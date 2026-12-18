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

The first upgrade that includes the new match model copies every old match, leg and turn into it. The old
tables are left untouched, and each copied match remembers its source, so the step can be repeated safely
and reversed (`manage.py migrate games 0001`). Old turns keep their total and are marked as imported; the
remaining score, bust and checkout flags are recomputed. A player that was deleted earlier is replaced by a
placeholder user called `deleted-player`, which cannot log in. Anything odd in the old data is copied
anyway and logged as a warning.

Verify the result afterwards:

```bash
docker exec dartboard python manage.py check_legacy_migration
```

It prints the number of matches, legs and turns and the sum of all turn totals for the old and the new
tables, and exits with an error if any of them differ.

## Health check

`GET /healthz` returns `{"status": "ok", "version": "…"}` and is used by the image's
`HEALTHCHECK`, so `docker ps` shows the container as `healthy`.
