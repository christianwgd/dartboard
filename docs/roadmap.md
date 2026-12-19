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
17. `feat(web): Enter any dart with one tap` — a third entry mode next to Numbers and Total.
18. `feat: Share a link to watch a match live` — view for a big screen or a phone, without an account.
19. A small scoring page for very old iPads, if still wanted (see below).
20. `feat: Suggest checkouts the way good players throw them` — better routes, and setup darts when no finish is left.

#### One-tap entry
Numbers needs two taps for a double or treble (modifier, then number) and Total enters three darts at once. The
All fields pad shows every possible dart as its own key, so each dart is exactly one tap:

- 20 singles, 20 doubles, 20 trebles, 25, Bull and Miss: 63 keys plus Undo. All singles come first, then all
  doubles, then all trebles, each in two rows (1-10 and 11-20).
- Doubles and trebles are tinted differently from singles (subtle, not dartboard red and green) and keep the
  letter prefix (D16, T20) so they can be told apart without colour.
- The score panel shrinks to make room. On screens too small for 63 keys (below 600 px wide in portrait or 960 px in
  landscape) the mode is not offered.
- Same engine, undo, chips and outbox as the other modes; only the input component is new. The chosen mode is
  remembered per device.

#### Watching along
A view for a big screen (a PC or TV next to the board) or a phone, so waiting players and others can follow the match.

- **A link instead of an account:** the match menu makes a link with a long random token, shown as a QR code too. Whoever
  has it can watch and nothing else. The match's players, its creator and staff can make or stop it.
- **When it ends:** when sharing is stopped, a day after the match is over, or after a week. A rematch takes the link
  along, so the screen moves on by itself.
- **Live updates:** the watcher asks `GET /watch/{token}?since=<version>` once a second; the server answers 204 when
  nothing changed, which costs two small queries. This works with the current gunicorn setup (no long-lived
  connections). Darts of the turn in progress are sent while a link exists and do not count until the turn is confirmed.
- **The view** (`/app/watch/{token}`): all scores side by side with the active one lit, the darts of the turn, the
  checkout suggestion, legs, averages and last turns, and the moments for bust, 180 and a won leg. It keeps the screen
  awake where the browser allows it.
- **The dartboard** lights up the field of every dart as it comes in. Only the field is known, so the dart stands in the
  middle of it. Scores come first: the board shrinks or goes when they would get too small, and it is not shown while
  everyone enters only totals.

#### Old iPads
iPads on iOS 9 (Safari 9) cannot run the app: the framework needs browser features from later versions. If it is still
wanted, a separate small page for them could offer sign-in and one-tap scoring only, with the same engine and API.

#### Better checkout suggestions
Each suggestion is the dart that needs the fewest visits to finish on average, judged by everywhere it may land and
not only by what happens when it hits. That is why 116 starts on T19: the single 19 leaves 97, still a finish. When two
darts are practically equal, the one on published checkout charts wins, because players know it.

- **No finish left:** the suggestion becomes a setup, in yellow instead of red: 59 with one dart gives single 19, which
  leaves 40.
- The table covers every score up to 180 with one, two or three darts, for double and master out. It is worked out ahead
  of time by `pnpm checkout:gen` (`web/scripts/checkout-table.mjs`), so it costs nothing on the iPad.
- The method follows Haugh and Wang, [Play Like the Pros?](https://arxiv.org/abs/2011.11031), without the opponent's
  score. The chart data combines four published charts.
- Later, perhaps: a favourite double per player, taken from their own statistics, and the opponent's score.

### Milestone 4 — Make it outstanding
- Installable app with an offline shell (PWA); WebKit end-to-end suite and bundle-size gate in CI.
- ~~A map of where each player's darts land~~ (done).
- ~~Guests~~ (done: *Add player* in Quick play needs only a name).
- Cricket (see below) and Around the Clock; seasons; achievements; computer opponents; an optional caller voice; CSV/JSON export.

#### Cricket
Three marks close a field (15 to 20 and the bull); further marks score while someone else is still open. Scoring is
*standard* (most points), *cutthroat* (the others get the points, fewest wins) or *none* (first to close everything).
In this order, one pull request each:

1. ~~**Rules**~~ (done) in `games/cricket.py` and `web/src/lib/engine/cricket.ts`, both run on `shared/cricket-vectors.json`.
2. ~~**Storing matches**~~ (done): the mode and its rules in the API, turns checked by the server. Every dart is entered, there are
   no totals. X01 statistics leave these matches out.
3. ~~**Playing**~~ (done): Cricket in match setup, a scoreboard with the marks, and a keypad with only the fields in play.
4. ~~**Watching and looking back**~~ (done): the watch page, match summary and history.
5. **Statistics:** marks per round, the average that counts in Cricket.

## How we work
- Each pull request is small, has a Conventional Commit title and one commit, and starts its description with "This PR".
- **Definition of done:** `ruff check` and `pytest` pass; for the frontend `pnpm check`, `pnpm test` and `pnpm build`
  pass; new rules and statistics have table-driven tests; migrations are tested against legacy fixtures; UI changes
  come with iPad landscape screenshots; `mkdocs build --strict` passes; the image builds and serves on port 8000 from
  an empty volume.
