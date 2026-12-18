#!/bin/sh
set -e

cmd="${1:-serve}"

if [ "$cmd" = "serve" ]; then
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
    --error-logfile -
fi

# Anything else is passed to manage.py, e.g. `docker run ... createsuperuser`
exec python manage.py "$@"
