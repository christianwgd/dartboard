# Local setup

Requires Python 3.12+ and [uv](https://docs.astral.sh/uv/) (or plain `pip`).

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

## Frontend

The interface is a SvelteKit (Svelte 5, TypeScript) single-page app in `web/`. Django serves it under `/app/`,
and `/` redirects there. Django itself only provides the JSON API, the admin (`/admin/`) and a few small
endpoints. It needs Node 22 and pnpm (the version is pinned in `web/package.json`; `corepack enable` picks it
up).

```bash
cd web
pnpm install
pnpm dev          # http://localhost:5173/app/
```

`pnpm dev` proxies `/api`, `/healthz`, `/admin`, `/static` and `/media` to Django on
`http://localhost:8000`, so run `python manage.py runserver` next to it. Set `DARTBOARD_API` to proxy to
another Django, for example `DARTBOARD_API=http://localhost:8015 pnpm dev`.

### Signing in locally

The app signs in against the Django API, so you need a user in the database that `runserver` (or the
container) uses:

```bash
python manage.py createsuperuser     # once, then sign in at http://localhost:5173/app/login
```

For the Docker preview, set `DJANGO_SUPERUSER_USERNAME` and `DJANGO_SUPERUSER_PASSWORD` (for example in
`.env.local`); the container creates the user on first start. The session cookie and the CSRF cookie are
set through the dev proxy, so `localhost:5173` and `localhost:8000` do not need extra configuration.
A user without a player gets one automatically when the app asks who is signed in (`GET /me`).

The scoring screen lives at `/app/match/<id>`. With `?demo` (or `?demo=4` for four players) in the address
and an API that does not know the match, it runs on an in-memory match so the keypads can be tried.

```bash
pnpm lint         # prettier + eslint
pnpm check        # svelte-check
pnpm test         # vitest
pnpm api:gen      # regenerate src/lib/api/schema.d.ts from ../shared/openapi.json
pnpm check:api    # fails when that file is stale (CI runs it)
pnpm build        # static build into web/build
pnpm brand        # rewrite the mark and wordmark SVGs in web/static/brand
pnpm icons        # rebuild PNG/ICO icons from web/static/brand/*.svg (also the docs favicon)
```

Django serves `web/build` under `/app/` (override the directory with `DARTBOARD_WEB_BUILD`). Hashed files in
`_app/immutable/` are cached for a year, `index.html` is never cached, and any `/app/...` path that is not a
file returns `index.html` so deep links work. Without a build, `/app/` answers with a 503 hint. The Docker
image builds the app in a Node stage, so no extra step is needed there.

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

## Demo data

To try the app with something to look at, create six demo players (anna, ben, chris, dana, emil, fiona),
the league "Friday Night" and two months of finished matches — quick play and league games, every dart recorded:

```bash
python manage.py seed_demo --password <a password for all demo users>
# in the container
docker exec -e DARTBOARD_DEMO_PASSWORD=<password> dartboard /entrypoint.sh seed_demo
```

Running it again leaves existing data alone.

### The public demo

The [demo](https://christianwgd.github.io/dartboard/demo/) is the same app without a server. `web/src/lib/demo/`
answers its requests in the browser: sample players and their statistics come from a file, and new matches are kept in
memory until the page is reloaded. `scripts/build-demo.sh <folder>` seeds a temporary database, lets the API write that
file (`manage.py export_demo`) and builds the app. The docs workflow publishes the result next to these pages.
