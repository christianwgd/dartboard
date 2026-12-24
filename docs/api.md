# API

Dartboard has a JSON API under `/api/v1/`. The web app is its main client, and it is the only
way the scoreboard talks to the server. It is built with [Django Ninja](https://django-ninja.dev/);
requests and responses are typed with Pydantic schemas.

The API covers signing in, the current user, players and their accounts, leagues, matches (creating them and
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
| `GET /me` | The signed-in user and their player (a user without a player gets one) |
| `PATCH /me/player` | Change your own nickname |
| `POST /me/password` | Change your own password |
| `GET /players`, `GET /players/{id}` | Active players, ordered by display name |
| `GET /computers` | The [computer opponents](computer.md) with their `computerAverage`, weakest first; use their ids in `POST /matches` |
| `POST /computers` | The computer opponent with a given `average` (10 to 120), added if there is none yet |
| `POST /players` | Add a player, with or without a way to sign in |
| `GET /players/{id}/profile` | A player with account details and what you may do with them |
| `PATCH /players/{id}` | Change first name, last name, nickname and `favouriteDouble` (20, 16 or `null`) |
| `POST /players/{id}/login` | Give a player without sign-in a username and password (staff) |
| `PUT /players/{id}/password` | Set a new password for another player (staff) |
| `PUT /players/{id}/active` | Deactivate or reactivate a player (staff) |
| `DELETE /players/{id}` | Delete a player who has no matches (staff) |
| `POST /players/{id}/avatar`, `DELETE /players/{id}/avatar` | Upload or remove a picture |
| `GET /leagues`, `GET /leagues/{id}` | Leagues with player ids, manager ids and whether you manage them |
| `POST /leagues` | Create a league; you become its manager |
| `PATCH /leagues/{id}`, `DELETE /leagues/{id}` | Rename, set members and managers, delete (managers and staff) |
| `POST /matches` | Start a match (quick play, or in a league) |
| `GET /matches`, `GET /matches/{id}` | Match list (summaries) and a full match with legs, turns and darts |
| `POST /matches/{id}/turns` | Record a turn (idempotent) |
| `DELETE /matches/{id}/turns/last` | Undo the last turn |
| `POST /matches/{id}/abort` | Abort a live match |
| `GET`, `POST`, `DELETE /matches/{id}/watch-link` | The match's watch link: read, create, stop (its players, whoever started it, staff) |
| `PUT /matches/{id}/watch-link/darts` | Show watchers the darts of the turn in progress |
| `GET /watch/{token}` | The match behind a watch link, no account needed; `204` when nothing changed since `?since=<version>` |
| `DELETE /matches/{id}` | Delete a mistaken match (staff or whoever started it) |
| `GET /stats/players/{id}` | A player's X01 totals and last 20 matches |
| `GET /stats/players/{id}/cricket` | The same for Cricket |
| `GET /stats/players/{id}/atc` | The same for Around the Clock, with the hit rate per number |
| `GET /stats/players/{id}/trend` | A player's average, first-9 average, checkout %, marks per round or hit rate over time |
| `GET /stats/players/{id}/hits` | How often a player hit each field |
| `GET /stats/head-to-head` | Two players against each other |
| `GET /achievements/players/{id}` | Every achievement, how far the player is and who has it |
| `GET /achievements/latest` | The newest achievements of everyone |
| `GET /matches/{id}/achievements` | What a finished match gave its players |
| `GET /training/players/{id}` | A player's finished training games, and how often each double hits in X01 matches |
| `PUT /training/sessions/{uuid}` | Store a finished training game (idempotent; the client picks the id) |
| `DELETE /training/sessions/{uuid}` | Delete one (its player, whoever recorded it, staff) |

Player display names are the nickname, else the first name, else the username.

## Players, leagues and accounts

Every player is a user account. There are two kinds:

- **Without sign-in** (`POST /players` with just `firstName`, optional `lastName` and `nickname`): the user gets a
  generated username and no usable password. Any signed-in user may add one, so a visiting friend can join in a
  few seconds.
- **With sign-in** (`username` and `password` as well): staff only. The password must pass the validators of
  `AUTH_PASSWORD_VALIDATORS` (length, not too common, not only digits, not like the name). The API never
  creates staff or superusers.

Who may do what:

| Action | Allowed |
| --- | --- |
| Edit names | staff for anyone; every user for themselves and for players without sign-in |
| Give a player a sign-in, set a password for someone else | staff (never for a superuser or yourself) |
| Deactivate, reactivate, delete | staff, never yourself and never a superuser |
| Change or remove a picture | yourself and staff |
| Change a league | managers of that league and staff |
| Delete a match | staff and the user who started it |

`GET /players/{id}/profile` returns the account details with `canEdit`, `canSetLogin`, `canSetPassword`,
`canDeactivate`, `canDelete` and `canChangeAvatar`, so a client only shows what the signed-in user may do. The
server checks every request regardless.

Deactivated players cannot sign in and disappear from `GET /players`; staff get them back with
`?includeInactive=true`. Their matches and statistics stay. A player who has played matches cannot be deleted
(`409`; deactivate them instead). A new league has the creator as manager and member; managers are always
members and a league keeps at least one manager. Deleting a league keeps its matches, which then count as
quick play.

Pictures are sent as `multipart/form-data` (field `file`): JPEG, PNG, GIF or WebP, up to 5 MB. The server decodes
the image, scales it down to 512 px and stores a PNG; anything that is not an image is refused. Changing your
own password needs the current one and keeps you signed in. Passwords are never returned or logged.

Errors for these endpoints are always `{"detail": "..."}` with a plain message: `400` for input that is not
valid, `403` for something you may not do, `409` when the state does not allow it.

## Matches

A match has a `mode`, `x01`, `cricket` or `atc` (Around the Clock), and the `config` of that game. For X01 that is `start` (101 to 1001), `inRule` and
`outRule`; for Cricket `scoring` (`standard`, `cutthroat` or `none`); for Around the Clock `advance` (`one`, `multiplier` or
`doubles`) and `bull`. All have `legsToWin` (1 to 11) and
`setsToWin` (1 to 7, or `null` for no sets). Rules of the other game answer `400`. A match also has players in throwing order (`playerIds`, 1 to 8, distinct; the position is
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

In Around the Clock a turn also needs its `darts`. Its `total` is how many numbers it moved on, `marks` the darts that
hit and `remainingAfter` how many numbers are left.

In Cricket a turn always needs its `darts`; a `total` answers `422`. The server works out the `marks` that counted
(those that closed a field or scored) and stores the points scored as `total`, in cutthroat counted once however many
players get them. `isCheckout` marks the turn that won the leg, `isBust` is never set and `remainingAfter` is always 0.
The marks and points of everyone follow from the darts of the leg.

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
aborted matches are left out). X01 numbers are aggregates over one stored row per player and finished leg
(`LegStat`), the other games' numbers over the turns, so the answers are fast and the number of database queries does not grow with the number of matches.

`GET /stats/players/{id}` takes optional filters: `leagueId`, and `from` / `to` (ISO datetimes; a leg counts when it
ended inside the period). It answers `matchesPlayed`, `matchesWon`, `legsPlayed`, `legsWon`, `avg` (3-dart
average), `first9Avg`, `checkoutPct`, `highestCheckout`, `bestLeg` (fewest darts), `count180`, `count140`,
`count100`, `highestTurn`, `busts`, `darts`, `scoreOnlyLegs` (legs from before per-dart entry) and `recent`: the
last 20 matches with `matchId`, `playedAt`, the player's `avg`, `won`, `legsWon`, `opponentIds` and `scoreOnly`.
A number that cannot be computed yet (no darts, no double thrown) is `null`.

`GET /stats/players/{id}/cricket` takes the same filters and answers `matchesPlayed`, `matchesWon`, `legsPlayed`,
`legsWon`, `mpr` (marks per round), `bestLeg` (fewest darts), `bestTurn`, `count9`, `count5`, `marks`, `darts` and
`recent`, where `avg` is the marks per round of the match.

`GET /stats/players/{id}/atc` does the same for Around the Clock: `hitRate` (percent), `bestLeg` (fewest darts),
`bestTurn` (most numbers), `perfectTurns` (three hits), `hits`, `darts`, `numbers` (`[{number, darts, hits}]`, 25 is the
bull) and `recent`, where `avg` is the hit rate of the match.

`GET /stats/players/{id}/trend?metric=avg|first9|checkoutPct|mpr|hitRate&bucket=match|week|month` (plus the same filters)
returns `[{t, value, n}]`, oldest first and at most the latest 200 points. `t` is the end of the match, or the
start of the week (Monday) or month; `mpr` is about Cricket, `hitRate` about Around the Clock, the others about X01; `n` is the number of legs behind the point. Points without a value (for
example a month with no double thrown at in `checkoutPct`) are left out.

`GET /stats/players/{id}/hits` (plus the same filters) lists `{segment, multiplier, n}`, most hit first. It counts the
darts that were entered one by one; a miss is segment 0. `mode=cricket` asks for the darts of Cricket matches instead of X01.

`GET /stats/head-to-head?a=&b=` looks at finished matches both players took part in and returns `matches` and,
for each side (`a`, `b`), `matchesWon`, `legsWon` and `avg` (measured in those matches only). With `mode=cricket` it compares Cricket matches and `avg` is marks per round, with `mode=atc` it is the hit rate. The same player
twice answers `400`.

The rows are kept up to date while you play: a checkout writes them, undoing it removes them. If they are ever
suspect, `python manage.py rebuild_legstats` recreates all of them from the stored turns (it is safe to run again,
and it also runs once as a data migration for matches that already exist).

## Achievements

They are described on the [Achievements](achievements.md) page. An award is one level that one player reached in one
match: `playerId`, `displayName`, `avatarUrl`, `key`, `name`, `glyph` (the sign on the medal), `group`, `text`, `level`
(1 is the first) of `levels`, `holders` (how many players have the achievement at any level), `at` and `matchId`. If a
match gives a player several levels of the same achievement, only the highest is listed.

- `GET /matches/{id}/achievements` lists the awards of a finished match, the rarest first; it is empty while the match is
  live. `GET /watch/{token}` has the same list as `awards`.
- `GET /achievements/latest?limit=6` lists the newest ones, at most one per player and match (`limit` up to 50).
- `GET /achievements/players/{id}` lists every achievement with `kind` (`count` adds up, `best` and `least` compare the
  highest or lowest value), the `goals` and `texts` of its levels, the player's `level`, `value`, `earned` (a time per
  level reached) and `matchId` (of the latest level), and `holders` (`[{playerId, level}]`).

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
