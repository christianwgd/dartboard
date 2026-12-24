# Architecture

How Dartboard is built, for anyone who wants to work on it. How to run it from source is in
[Development](development.md).

## Overview

- **Django is the backend** and owns auth, data and statistics. SQLite in WAL mode is enough at home and club scale.
- **SvelteKit (Svelte 5) as a static SPA in `web/`**, built with `adapter-static` and served by Django from the
  same container. A catch-all view returns `index.html` for every path outside `/api`, `/admin`, `/static`, `/media`
  and `/healthz`. Hashed assets are cached for a year; `index.html` and the service worker are never cached.
- **pnpm** (version pinned in `packageManager`), Node 22 LTS, exact dependency versions.
- **The oldest supported browser is Safari 15 on iPadOS 15.** `build.target` and `cssTarget` are
  `safari15`. No Tailwind v4, no `:has()`, container queries, CSS nesting, `color-mix`, `dvh`, `<dialog>` or `inert`.
  Small polyfills for `Array.prototype.at`, `Object.hasOwn`, `structuredClone` and `crypto.randomUUID`.
- **Styling** is plain CSS: one `tokens.css` with custom properties plus component-scoped styles. Icons are inline SVG.
- **API: Django Ninja** at `/api/v1/`, session cookie auth with CSRF (`X-CSRFToken`). The OpenAPI schema is
  exported by a management command and committed; `openapi-typescript` + `openapi-fetch` generate the typed client,
  and CI fails if either is stale.

## Data model

- `Match` (mode, JSON config with the rules of the game, legs and sets to win; status; league; winner `SET_NULL`)
  with `MatchPlayer` seats, so matches can have 1 to 8 players. `Leg` stores its starting seat.
- `Turn` is the source of truth: a **client-generated UUID primary key** (retries are no-ops), total, remaining
  after, bust and checkout flags, darts used, darts at a double. **`Dart` rows are optional detail**
  (segment 0-20 or 25, multiplier 0-3): per-dart entry stores them, quick total entry does not.
- `LegStat` is a per-leg, per-player snapshot written when a leg ends and rebuildable by a management command.
  Statistics are ORM aggregates over it; no materialised totals beyond that.
- **Data from the first version is migrated, never lost**: old turns become `Turn` rows with their total and `legacy=True`
  (the old throws are scores without a segment, so they never become `Dart` rows). The old tables are dropped by a
  migration that first verifies the copy (counts and sum of turn totals) and refuses otherwise; the container backs
  up the SQLite file before applying migrations.

## Scoring

- Rules live in a **pure TypeScript engine** (`web/src/lib/engine`): state is derived by replaying turns, so undo
  is "replay all but the last". The Python side validates submitted turns with the same rules. Both run the
  same test vectors (`shared/x01-vectors.json`, `shared/cricket-vectors.json`, `shared/atc-vectors.json`) so they cannot drift.
- The client never waits for the network: every turn is applied locally, saved to `localStorage`, and sent through
  an outbox that retries until the server acknowledges it. A service worker keeps a copy of the app on the device, and
  the scoring screen keeps the matches it opened, so both work [without a connection](app.md#without-a-connection).
- Input: a number keypad with double and treble toggles, a keypad with one key per field, and a turn-total pad that
  rejects impossible totals. Keys react on `pointerdown`. Undo removes the last dart and works across turns and busts.
  Checkout routes and setup darts come from a table worked out ahead of time and update for the darts left.

## Statistics

- **3-dart average** = 3 × points ÷ darts. Bust turns count their darts and score 0.
- **First-9 average** = 3 × points in the first nine darts ÷ darts used (fewer than nine if the leg ended sooner).
- **Checkout %** = checkouts ÷ darts at a double (only from per-dart turns); **finishing rate** = legs won ÷ legs where the player had a finish left.
- Counts of 100+, 140+ and 180 turns; highest finish; best leg in darts; win rates; head-to-head; rolling last 10 / 30 / 100 legs.
- X01 statistics are aggregates over one row per player and leg (`LegStat`); Cricket and Around the Clock
  statistics are aggregates over
  the turns, which store their marks.
- Training games are rows of their own (`TrainingSession`) with all their darts, never matches. The client plays them alone
  and sends the finished game; the server judges it again from the darts. Rules: `games/training.py` and
  `web/src/lib/engine/training.ts`, held together by `shared/training-vectors.json`.
- Matches from before per-dart entry are marked as score-only in the UI.
- Achievements are not stored. `games/achievements.py` goes through all finished matches in order and notes which match
  first reached each goal, so new ones apply to old matches and an undo takes them back. The result is kept in memory
  until another match is finished, undone or deleted.
