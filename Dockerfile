# syntax=docker/dockerfile:1.7

#########################
# Web stage: SvelteKit   #
#########################
# The result is the same for every architecture, so build it once on the machine's own. Under
# emulation Node crashes now and then ("Illegal instruction").
FROM --platform=$BUILDPLATFORM node:22-alpine AS web

ENV PNPM_HOME=/pnpm
ENV PATH="$PNPM_HOME:$PATH"
RUN corepack enable

WORKDIR /web
COPY web/package.json web/pnpm-lock.yaml web/.npmrc ./
RUN --mount=type=cache,id=pnpm-store,target=/pnpm/store \
    pnpm install --frozen-lockfile --store-dir /pnpm/store
COPY web/ ./
RUN pnpm build

############################
# Build stage: dependencies #
############################
FROM python:3.15-slim AS build

COPY --from=ghcr.io/astral-sh/uv:0.9 /uv /usr/local/bin/uv
ENV UV_COMPILE_BYTECODE=1 \
    UV_LINK_MODE=copy \
    UV_PYTHON_DOWNLOADS=never

WORKDIR /app
RUN uv venv /opt/venv
COPY requirements.txt .
RUN --mount=type=cache,target=/root/.cache/uv \
    VIRTUAL_ENV=/opt/venv uv pip install -r requirements.txt

COPY . .
# Collect and pre-compress static files (whitenoise serves brotli/gzip variants)
RUN DJANGO_DEBUG=false DJANGO_STATIC_ROOT=/app/staticfiles \
    /opt/venv/bin/python manage.py collectstatic --noinput

#####################
# Runtime stage      #
#####################
FROM python:3.15-slim AS runtime

ARG VERSION=dev
LABEL org.opencontainers.image.title="Dartboard" \
      org.opencontainers.image.description="Self-hosted darts scoring with long-term statistics" \
      org.opencontainers.image.source="https://github.com/christianwgd/dartboard" \
      org.opencontainers.image.licenses="MIT" \
      org.opencontainers.image.version="${VERSION}"

ENV PATH="/opt/venv/bin:$PATH" \
    PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    DJANGO_DEBUG=false \
    DJANGO_STATIC_ROOT=/app/staticfiles \
    DARTBOARD_DATA_DIR=/data \
    DARTBOARD_PERSIST_SECRET_KEY=true \
    DJANGO_ALLOWED_HOSTS=* \
    PORT=8000 \
    GUNICORN_WORKERS=2

RUN groupadd --system --gid 1000 dartboard \
 && useradd --system --uid 1000 --gid dartboard --home /app dartboard \
 && mkdir -p /data && chown dartboard:dartboard /data

WORKDIR /app
COPY --from=build /opt/venv /opt/venv
COPY --from=build --chown=dartboard:dartboard /app /app
COPY --from=web --chown=dartboard:dartboard /web/build /app/web/build
COPY --chmod=755 docker/entrypoint.sh /entrypoint.sh

USER dartboard
VOLUME ["/data"]
EXPOSE 8000

HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD python -c "import os,urllib.request,sys; sys.exit(0 if urllib.request.urlopen(f'http://127.0.0.1:{os.environ.get(\"PORT\",\"8000\")}/healthz', timeout=4).status == 200 else 1)"

ENTRYPOINT ["/entrypoint.sh"]
CMD ["serve"]
