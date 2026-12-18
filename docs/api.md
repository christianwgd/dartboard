# API

Dartboard has a JSON API under `/api/v1/`. The new web app is its main client, and it is the only
way the scoreboard talks to the server. It is built with [Django Ninja](https://django-ninja.dev/);
requests and responses are typed with Pydantic schemas.

The first version covers signing in, the current user, players and leagues. Matches follow in a
later release.

## Authentication

The API uses the normal Django session cookie plus CSRF protection. A client signs in like this:

1. `GET /api/v1/auth/csrf` sets the `csrftoken` cookie and returns `{"csrfToken": "..."}`.
2. `POST /api/v1/auth/login` with the JSON body `{"username": "...", "password": "..."}` and the
   header `X-CSRFToken: <token>`. On success the response is the current user and the session
   cookie is set. Wrong credentials return `400` with `{"detail": "..."}`.
3. Send the cookie with every request. Every request that changes data (`POST`, `PATCH`, ...) must
   also carry `X-CSRFToken`. Without it the API answers `403`.
4. `POST /api/v1/auth/logout` ends the session.

Requests without a valid session get `401`, unknown ids get `404`, both as `{"detail": "..."}`.

```bash
curl -c jar -s localhost:8000/api/v1/auth/csrf
TOKEN=$(awk '/csrftoken/ {print $7}' jar)
curl -b jar -c jar -H "X-CSRFToken: $TOKEN" -H 'Content-Type: application/json' \
  -d '{"username":"admin","password":"change-me"}' localhost:8000/api/v1/auth/login
curl -b jar localhost:8000/api/v1/me
```

Sessions last 90 days. Set `DJANGO_SESSION_DAYS` to change that (see [Configuration](configuration.md)).

## Endpoints

| Method and path | Purpose |
| --- | --- |
| `GET /auth/csrf` | Set the CSRF cookie and return the token |
| `POST /auth/login`, `POST /auth/logout` | Start and end a session |
| `GET /me` | The signed-in user and their player |
| `PATCH /me/player` | Change your own nickname |
| `GET /players`, `GET /players/{id}` | Players, ordered by display name |
| `GET /leagues`, `GET /leagues/{id}` | Leagues with player ids, manager ids and whether you manage them |

## Interactive docs

With `DJANGO_DEBUG=true` (the local default) Swagger UI is available at
[`/api/v1/docs`](http://localhost:8000/api/v1/docs). It is switched off in production; the raw
schema stays at `/api/v1/openapi.json`.

## OpenAPI schema and typed clients

The schema is committed as `shared/openapi.json`, and the frontend client is generated from it.
After changing an endpoint or a schema, regenerate it:

```bash
python manage.py export_openapi            # writes shared/openapi.json
python manage.py export_openapi --output /tmp/openapi.json
```

A test compares the committed file with a fresh export, so `pytest` (and CI) fails if you forget.
The version in the schema follows the release version; release-please updates it with each release.

The generated TypeScript types live in `web/src/lib/api/schema.d.ts`. Run `pnpm api:gen` in `web/` after
exporting a new schema; `pnpm check:api` (part of the web CI job) fails if the file is out of date.
