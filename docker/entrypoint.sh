#!/bin/sh
set -e

cmd="${1:-serve}"

backup_before_migrate() {
  data_dir="${DARTBOARD_DATA_DIR:-/data}"
  db="${DARTBOARD_DB_PATH:-$data_dir/dartboard.db}"
  [ -f "$db" ] || return 0
  if python manage.py migrate --check >/dev/null 2>&1; then
    return 0
  fi
  backup_dir="$data_dir/backups"
  mkdir -p "$backup_dir"
  target="$backup_dir/dartboard-$(date -u +%Y%m%dT%H%M%SZ).db"
  echo "▶ Unapplied migrations found, backing up the database to $target"
  python - "$db" "$target" <<'PY'
import sqlite3
import sys

source = sqlite3.connect(sys.argv[1])
target = sqlite3.connect(sys.argv[2])
with target:
    source.backup(target)
target.close()
source.close()
PY
  # Keep only the newest 5 backups
  ls -1t "$backup_dir"/dartboard-*.db | tail -n +6 | while read -r old; do rm -f "$old"; done
}

if [ "$cmd" = "serve" ]; then
  backup_before_migrate

  echo "▶ Applying database migrations"
  python manage.py migrate --noinput

  # Optional first-run admin account; never touches an existing user
  if [ -n "$DJANGO_SUPERUSER_USERNAME" ] && [ -n "$DJANGO_SUPERUSER_PASSWORD" ]; then
    python manage.py shell -c "
import os
from django.contrib.auth import get_user_model
User = get_user_model()
name = os.environ['DJANGO_SUPERUSER_USERNAME']
if User.objects.filter(username=name).exists():
    print(f'▶ Admin user {name!r} already exists')
else:
    User.objects.create_superuser(name, os.environ.get('DJANGO_SUPERUSER_EMAIL', ''), os.environ['DJANGO_SUPERUSER_PASSWORD'])
    print(f'▶ Created admin user {name!r}')
"
  fi

  echo "▶ Starting Dartboard on port ${PORT}"
  exec gunicorn dartboard.wsgi:application \
    --bind "0.0.0.0:${PORT}" \
    --workers "${GUNICORN_WORKERS}" \
    --threads 4 \
    --worker-tmp-dir "${GUNICORN_TMP_DIR:-/dev/shm}" \
    --access-logfile - \
    --error-logfile - \
    --no-control-socket
fi

# Anything else is passed to manage.py, e.g. `docker run ... createsuperuser`
exec python manage.py "$@"
