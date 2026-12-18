# Rebuild roadmap

Dartboard is being rebuilt to replace Dartsmind on the iPad at the oche: instant input on old hardware,
long-term statistics for a fixed group of players, and a look of its own. This page records the decisions
from the planning round (frontend, backend, product, design and DevOps reviews) and the order in which
features ship. Each item is one pull request.

## Decisions

### Architecture
- **Django stays the backend** and owns auth, data and statistics. SQLite in WAL mode is enough at home and club scale.
- **SvelteKit (Svelte 5) as a static SPA in `web/`**, built with `adapter-static` and served by Django from the
  same container. A catch-all view returns `index.html` for every path outside `/api`, `/admin`, `/static`, `/media`
  and `/healthz`. Hashed assets are cached for a year; `index.html` and the service worker are never cached.
- **pnpm** (version pinned in `packageManager`), Node 22 LTS, exact dependency versions. If SvelteKit 3 / Vite 8
  tooling breaks on day one, fall back to SvelteKit 2 / Vite 7.
- **Browser floor: Safari 15 on iPadOS 15** until the real iPad is confirmed. `build.target` and `cssTarget` are
  `safari15`. No Tailwind v4, no `:has()`, container queries, CSS nesting, `color-mix`, `dvh`, `<dialog>` or `inert`.
  Small polyfills for `Array.prototype.at`, `Object.hasOwn`, `structuredClone` and `crypto.randomUUID`.
- **Styling** is plain CSS: one `tokens.css` with custom properties plus component-scoped styles. Icons are inline SVG.
  Font Awesome, Bootstrap and jQuery are gone together with the old screens.
- **API: Django Ninja** at `/api/v1/`, session cookie auth with CSRF (`X-CSRFToken`). The OpenAPI schema is
  exported by a management command and committed; `openapi-typescript` + `openapi-fetch` generate the typed client,
  and CI fails if either is stale.

### Quick play first, leagues optional
- Most groups just want to play each other. **Quick play** is the default: pick players, pick the game, throw.
- **Leagues are opt-in** for groups that want standings. A match belongs to a league only when one is chosen in
  match setup; the Leagues tab only appears once a league exists.
- Statistics always cover every match a player threw, with an optional league filter.

### Data model (v2)
- `Match` (mode, JSON config: start score, in/out rule, legs and sets to win; status; league; winner `SET_NULL`)
  with `MatchPlayer` seats, so matches can have 1 to 8 players. `Leg` stores its starting seat.
- `Turn` is the source of truth: a **client-generated UUID primary key** (retries are no-ops), total, remaining
  after, bust and checkout flags, darts used, darts at a double. **`Dart` rows are optional detail**
  (segment 0-20 or 25, multiplier 0-3): per-dart entry stores them, quick total entry does not.
- `LegStat` is a per-leg, per-player snapshot written when a leg ends and rebuildable by a management command.
  Statistics are ORM aggregates over it; no materialised totals beyond that.
- **Legacy data is migrated, never lost**: old turns become `Turn` rows with their total and `legacy=True`
  (the old throws are scores without a segment, so they never become `Dart` rows). The old tables are dropped by a
  migration that first verifies the copy (counts and sum of turn totals) and refuses otherwise; the container backs
  up the SQLite file before applying migrations.

### Scoring
- Rules live in a **pure TypeScript engine** (`web/src/lib/engine`): state is derived by replaying turns, so undo
  is "replay all but the last". The Python side validates submitted turns with the same rules. Both run one shared
  set of test vectors (`shared/x01-vectors.json`) so they cannot drift.
- The client never waits for the network: every turn is applied locally, saved to `localStorage`, and sent through
  an outbox that retries until the server acknowledges it.
- Input: a board keypad (1-20, 25, miss, double and treble toggles, reacting on `pointerdown`) and a turn-total pad
  that rejects impossible totals. Undo removes the last dart and works across turns and busts. Checkout routes come
  from a lookup table for 2 to 170 and update for the darts left.

### Statistics (definitions)
- **3-dart average** = 3 × points ÷ darts. Bust turns count their darts and score 0.
- **First-9 average** = 3 × points in the first nine darts ÷ darts used (fewer than nine if the leg ended sooner).
- **Checkout %** = checkouts ÷ darts at a double (only from per-dart turns); **finishing rate** = legs won ÷ legs where the player had a finish left.
- Counts of 100+, 140+ and 180 turns; highest finish; best leg in darts; win rates; head-to-head; rolling last 10 / 30 / 100 legs.
- Matches from before per-dart entry are marked as score-only in the UI.

### Design
- Direction "pub slate": chalk-white numerals on a green-black slate, brass for structure and the active player,
  flight red only for the main action, checkout hints and bust, sisal green only for wins. Light "day" theme on
  cool grey-green paper. Pub mode is the default on the scoring screen.
- Type: Bricolage Grotesque (scores, headings; tabular figures) and Instrument Sans (interface), self-hosted via Fontsource.
- No cards with shadows, no all-caps labels, no page-load animation. Motion only answers input: key press, the
  score wiping to its new value when a turn is committed, a brass sweep when a leg is won. Reduced motion is respected.
- Touch targets at least 56 px (keypad 72 px), scoring text at least 20 px, scores readable from 3 m.
- The working product name in the interface is open (proposal: **Oche**); the repository and image stay `dartboard`.

## Pull requests

### Milestone 0 — Platform
1. `feat: Ship Dartboard as a Docker image with automatic releases and docs` ([#20](https://github.com/christianwgd/dartboard/pull/20))
2. `feat(web): Serve a SvelteKit app from the Django container` — scaffold `web/`, design tokens and fonts, Docker node stage, SPA catch-all, cache headers, web CI job.
3. `feat(api): Add a typed JSON API with session login` — Django Ninja, CSRF, `me`, players, leagues, OpenAPI export, generated client.
4. `feat(match): Store matches for any number of players with per-dart detail` — v2 models, Python X01 rules, shared vectors.
5. `feat(match): Move existing matches to the new model` — data migration with checksums, pre-migration SQLite backup.
6. `ci: Run all checks in one fast workflow` — `ci.yml`, Python 3.15, PR title check, PR template with the definition of done.

### Milestone 1 — Play a match
7. `feat(web): Score X01 legs in the browser` — TypeScript engine, checkout table, test vectors.
8. `feat(brand): Give the app its own logo and icons`.
9. `feat(web): Sign in and find your way around` — app shell, login, home.
10. `feat(api): Record turns safely from the scoreboard` — match, turn, undo and batch sync endpoints, 409 on conflicts.
11. `feat(web): Set up a match` — players in throw order, game, legs, finish rule; quick play by default, league optional.
12. `feat(web): Score a match on the iPad` — scoreboard, keypad, undo, bust, checkout hints, outbox.

Follow-ups from the first round on the iPad (in the release 1.1 scope):

- `feat(web): Drag players into throwing order` — drag and drop with pointer events instead of up/down arrows, with a
  keyboard alternative.
- The scoring screen gets unlimited undo (one dart per press, back to the first dart of the match, also from the match
  summary), a layout that holds at every window size, and calm animations (count-down of the score, dart chips, 180).

### Milestone 2 — Statistics
13. `feat(stats): Compute player statistics` — `LegStat`, aggregates, endpoints.
14. `feat(web): Show each player's statistics and trends` — profile, uPlot charts loaded on demand.
15. `feat(web): Review finished matches` — history and match summary.
16. `feat(web): Show league standings` — only for groups that use leagues.

### Milestone 3 — Faster entry and watching along
17. `feat(web): Enter any dart with one tap` — a third entry mode next to Board and Total.
18. `feat(api): Let players follow a live match` — change feed and permissions for watching.
19. `feat(web): Watch a live match on a big screen` — spectator view.
20. `feat: Suggest checkouts the way good players throw them` — better routes, and setup darts when no finish is left.

#### One-tap entry
Board needs two taps for a double or treble (modifier, then number) and Total enters three darts at once. The
one-tap pad shows every possible dart as its own key, so each dart is exactly one tap:

- 20 singles, 20 doubles, 20 trebles, 25, Bull and Miss: 63 keys. In landscape a 3 × 21 grid (singles, doubles,
  trebles in rows, numbers in columns, bull keys and Miss at the end); in portrait the rows wrap into a 6 × 11 grid.
- Doubles and trebles are tinted differently from singles (subtle, not dartboard red and green) and keep the
  letter prefix (D16, T20) so they can be told apart without colour.
- Keys are about 50 px on a 1024 px wide iPad, the smallest size we accept for this mode; the score panel shrinks
  to make room. On screens too small for 63 keys the mode is not offered.
- Same engine, undo, chips and outbox as the other modes; only the input component is new. The chosen mode is
  remembered per device.

#### Spectator mode
A view for a big screen (a PC or TV next to the board) so the waiting players and others can follow the match.

- **Who may watch:** only users who play in the match. The API checks that the signed-in user's player has a seat
  in it; everyone else gets 403. (Writing turns stays open to any signed-in user for now; restricting it to the
  match's players is part of this change.)
- **Signing in on a second device works already:** Django stores one session per browser, so the same user can be
  signed in on the iPad and on the PC at once. Signing out on one does not sign out the other.
- **Live updates:** every change to a match bumps a version number. The spectator polls
  `GET /matches/{id}/live?since=<version>` once a second; the server answers `304 Not Modified` when nothing
  changed, so the poll costs one small indexed query. This works with the current gunicorn setup (no long-lived
  connections) and a one-second delay is fine for watching darts. Server-sent events can replace polling later
  without changing the view.
- **The view** (`/app/match/{id}/watch`, opened from a "Watch on another screen" link on the scoring screen and
  from Home for live matches): read-only, no keypad, sized for a TV across the room. All players' remaining scores
  side by side with the active one highlighted, the darts of the current turn, the checkout suggestion, legs and
  sets, averages, and the last few turns per player. Bust, leg won, 180 and match won get the same moments as on
  the scoreboard. It keeps the screen awake where the browser allows and switches to the next match those players
  start (Rematch) by itself.
- **Day or pub colours** follow the screen's setting like the rest of the app.

#### Better checkout suggestions
Today's routes come from a simple cost per dart and are often not what a good player would throw: 116 gives T20, T16,
D4 instead of T19, 19, D20. The rules need research first (published checkout charts, and the maths on choosing
targets), then one engine feature:

- **Prefer singles and big doubles.** A route with one treble beats a route with two, and it should leave a favourite
  double (D20, D16, then others that halve well).
- **Plan for the miss.** Judge the first dart by what is left when it lands in the single, not only when it hits. A
  first dart whose single still leaves a finish with the darts in hand wins over one that does not.
- **Always suggest something useful below 180.** When the score cannot be finished with the darts in hand, suggest the
  dart that leaves a good finish for the next turn: 59 with one dart left gives single 19, which leaves D20. This is
  shown differently from a finish, so nobody mistakes it for one.
- **Respect the finish rule** (double, master, straight) and the number of darts left, and recalculate after each dart.
- Tested against a table of reference routes from the research, including 116 and 59 above. It has to stay instant on
  the old iPad, so the table is computed ahead of time.
- Later, perhaps: a favourite double per player, taken from their own statistics.

### Milestone 4 — Make it outstanding
- Installable app with an offline shell (PWA); WebKit end-to-end suite and bundle-size gate in CI.
- Guests, Cricket and Around the Clock; seasons; achievements; computer opponents; an optional caller voice; CSV/JSON export.

## How we work
- Each pull request is small, has a Conventional Commit title and one commit, and starts its description with "This PR".
- **Definition of done:** `ruff check` and `pytest` pass; for the frontend `pnpm check`, `pnpm test` and `pnpm build`
  pass; new rules and statistics have table-driven tests; migrations are tested against legacy fixtures; UI changes
  come with iPad landscape screenshots; `mkdocs build --strict` passes; the image builds and serves on port 8000 from
  an empty volume.
