# API

Dartboard has a JSON API under `/api/v1/`. The new web app is its main client, and it is the only
way the scoreboard talks to the server. It is built with [Django Ninja](https://django-ninja.dev/);
requests and responses are typed with Pydantic schemas.

The API covers signing in, the current user, players, leagues, matches (creating them and
recording turns from the scoreboard) and statistics.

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
| `POST /matches` | Start a match (quick play, or in a league) |
| `GET /matches`, `GET /matches/{id}` | Match list (summaries) and a full match with legs, turns and darts |
| `POST /matches/{id}/turns` | Record a turn (idempotent) |
| `DELETE /matches/{id}/turns/last` | Undo the last turn |
| `POST /matches/{id}/abort` | Abort a live match |
| `GET /stats/players/{id}` | A player's totals and last 20 matches |
| `GET /stats/players/{id}/trend` | A player's average, first-9 average or checkout % over time |
| `GET /stats/head-to-head` | Two players against each other |

Player display names are the nickname, else the first name, else the username.

## Matches

A match has a `config` (`start` 101 to 1001, `inRule` and `outRule`, `legsToWin` 1 to 11, `setsToWin`
1 to 7 or `null` for no sets), players in throwing order (`playerIds`, 1 to 8, distinct; the position is
the seat) and optionally a `leagueId`. Without a league it is a quick-play match. With one, every player
must be a member of that league, otherwise the answer is `400`.

`POST /matches` answers `201` with the match and its first, open leg (index 0, starter seat 0). A full
match (`GET /matches/{id}`) lists `legs` in order (`index` counts across the whole match) and each leg its
`turns`. With sets, `setNo` is set and the leg `ord` restarts in every set. `legsWon` of a player counts the
legs of the current set (of the match when there are no sets); `setsWon` the sets.

`GET /matches` returns summaries (the match without `legs`), newest first. Filters: `status`
(`live`, `done`, `aborted`), `playerId`, `leagueId`, `limit` (default 20, at most 100) and `before` (an ISO
datetime; pass the `createdAt` of the last match you have to load the next page).

### Recording turns

`POST /matches/{id}/turns` takes `{id, legIndex, seat, darts | total, clientTs?}`. Send either `darts`
(1 to 3 `{segment, multiplier}`; a miss is 0/0, the bull 25 with multiplier 1 or 2) or a `total`.
The server applies the X01 rules: remaining score, bust (a bust stores `total` 0 and keeps the remaining
score), checkout, and for darts the number of darts thrown at a double (empty for totals and with
straight-out). A checkout closes the leg, updates the legs and sets won, and either opens the next leg
(the starter rotates every leg) or finishes the match (`status` `done`, `winnerPlayerId`, `finishedAt`).

Seats throw in order, starting with the leg's `starterSeat`.

### Offline-safe submission

The scoreboard may be offline or lose the response, so a turn can be sent more than once:

- `id` is a UUID the client generates for each turn. Sending the same `id` again changes nothing and
  answers `200` with the current match (a new turn answers `201`). Queue turns and resend them until you
  get a `200` or `201`.
- `legIndex` and `seat` say where the client thinks the turn belongs. If the match is not live, that leg
  is not the open one, or it is not that seat's turn, the answer is `409` with
  `{"detail": "...", "match": {...}}`. The match in the body is the current server state: replace the local
  state with it, and show the user that queued turns that no longer fit were dropped. Do not retry a `409`.
- Invalid darts or totals answer `422` with `{"detail": "..."}`. Do not retry those either.
- Turns are applied one at a time per match (the match is locked while it is updated), so two devices
  writing to one match cannot interleave.

`DELETE /matches/{id}/turns/last` removes the last turn of the match and answers `200` with the match. It
reopens a leg that was closed by that turn, reopens a finished match and removes the empty leg that was opened
after a checkout; legs, sets, darts thrown and the winner are restored exactly. `409` when there is no turn
(or the match was aborted). `POST /matches/{id}/abort` ends a live match (`status` `aborted`); `409` for
matches that are not live.

## Statistics

All numbers are defined on the [Statistics](statistics.md) page. They cover finished matches only (live and
aborted matches are left out) and are aggregates over one stored row per player and finished leg
(`LegStat`), so the answers are fast and the number of database queries does not grow with the number of matches.

`GET /stats/players/{id}` takes optional filters: `leagueId`, and `from` / `to` (ISO datetimes; a leg counts when it
ended inside the period). It answers `matchesPlayed`, `matchesWon`, `legsPlayed`, `legsWon`, `avg` (3-dart
average), `first9Avg`, `checkoutPct`, `highestCheckout`, `bestLeg` (fewest darts), `count180`, `count140`,
`count100`, `highestTurn`, `busts`, `darts`, `scoreOnlyLegs` (legs from before per-dart entry) and `recent`: the
last 20 matches with `matchId`, `playedAt`, the player's `avg`, `won`, `legsWon`, `opponentIds` and `scoreOnly`.
A number that cannot be computed yet (no darts, no double thrown) is `null`.

`GET /stats/players/{id}/trend?metric=avg|first9|checkoutPct&bucket=match|week|month` (plus the same filters)
returns `[{t, value, n}]`, oldest first and at most the latest 200 points. `t` is the end of the match, or the
start of the week (Monday) or month; `n` is the number of legs behind the point. Points without a value (for
example a month with no double thrown at in `checkoutPct`) are left out.

`GET /stats/head-to-head?a=&b=` looks at finished matches both players took part in and returns `matches` and,
for each side (`a`, `b`), `matchesWon`, `legsWon` and `avg` (measured in those matches only). The same player
twice answers `400`.

The rows are kept up to date while you play: a checkout writes them, undoing it removes them. If they are ever
suspect, `python manage.py rebuild_legstats` recreates all of them from the stored turns (it is safe to run again,
and it also runs once as a data migration for matches that already exist).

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
