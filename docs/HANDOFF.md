# Handoff — start here in a new session

Everything below is what a fresh agent needs. `AGENTS.md` at the repo root is the durable version; this file is the *current* state and the next task.

## State at handoff

| Item | Value |
| --- | --- |
| Repo | `~/personal-projects/incubyte-assignment/gatepass` → `github.com/Goutam-11/gatepass` (public, 138 commits) |
| Deployed API | `https://gatepass.goutamkumar-sharmq.workers.dev` |
| Tests | **318 passing**, 26 files · `tsc --noEmit` clean |
| Done | Phases 0–6: foundation, platform spike, domain rules, schema + migration, auth, rate limiting, events, bookings (booking, cancellation, `/me`, event-delete rule; verifier pass included) |
| Next | **Phase 7 — SPA core: router, auth shell, dashboard, URL-synced filters, booking modal** |
| Bruno | `gatepass-api/` covers health, auth, events and bookings (68 requests, 193 tests, PASS; one booked fixture left per run by design) |

Open items carried forward:

- **FK `RESTRICT` for `bookings_event_id_fkey`** — the top item. `DELETE /api/events/:id` refuses an event with any booking, but the `NOT EXISTS` is evaluated against the statement snapshot; a booking committed after that snapshot but before the delete's row lock would be invisible and the existing `ON DELETE CASCADE` would remove it. Fix: migrate the FK to `RESTRICT` and map SQLSTATE `23503` → `409 EVENT_HAS_BOOKINGS`. The CLI cannot apply migrations from this machine (Neon DNS is broken locally); the Phase 3 hand-ledger route is the fallback.
- **Seed script (D19)** not written: one admin, one organizer, six demo events. The live catalogue holds **15 fixtures** (4 from Phase 5, 7 from the verifier, 4 from probes/collection). A booked event cannot be deleted, so runs accumulate; Phase 7 screenshots need the seed first.
- **Integration tests in CI** not wired: `test` branch `br-restless-feather-bijfnvzm` exists and is empty by design. The parallel-booking race is the first spec that belongs there.
- **Neon password rotation is deferred** by the owner. The Worker still authenticates with a credential that was exposed in an earlier session transcript. Rotation = console → Roles → `neondb_owner` → Reset password → update `apps/api/.env` → `wrangler secret put DATABASE_URL`.
- **Documentation deliverables** (`README.md` at root, screenshots, `prompts/`, test report) belong to Phase 9.

## The prompt for the next session

> Continue building **Gatepass** at `~/personal-projects/incubyte-assignment/gatepass`. It is an event ticket booking system for the Incubyte assessment; phases 0–6 are complete and deployed, 318 tests pass, and the Bruno collection is green against production (68 requests, 193 tests).
>
> **Read first, in this order:** `AGENTS.md`, `docs/PLAN.md` §1 (decision table), §3.3 (single-writer rule), §7 (UI spec) and §9, then `decisions/phase-6-bookings.md`, `decisions/phase-5-events.md` and `decisions/tooling-api-collection.md`.
>
> **Your task: Phase 7 — SPA core.** `apps/web/` is not built yet; D20 fixes the stack (Vite 8, React 19, TypeScript strict, Tailwind 4.3, React Router 8, TanStack Query 5). Build:
>
> 1. **Router + auth shell** — register, login, become-organizer; the JWT in `localStorage` (D7), attached to API calls; a `401` redirects to `/login?returnTo=<path>`; guarded routes.
> 2. **Dashboard `/`** — event cards from `GET /api/events` with `imageUrl` and the deterministic category placeholder (D30); filters `q`, `venue`, `category`, `from`, `to`, `minPrice`, `maxPrice` plus `page`/`pageSize`, debounced and URL-synced (D21); the states in §7.5, including sold out, started, empty and error.
> 3. **Booking modal** — ticket stepper capped at `min(10, seatsAvailable)`, live total in paise, server `409 EVENT_NOT_BOOKABLE` rendered inline, success state with a link to `/bookings`.
> 4. **My bookings `/bookings`** only if time allows; the organizer console (§7.4) is Phase 8.
>
> **Tests that must exist** (Vitest + Testing Library, the three specs in §10): the stepper's upper bound, disabled states for sold-out and started events, and filter → URL sync.
>
> **Before screenshots:** write the D19 seed (one admin, one organizer, six future events). Fifteen fixtures are not a demo catalogue, and a booked event cannot be deleted, so cleaning up through the API is not an option.
>
> **Rules:** the API is already deployed; do not change `apps/api` unless a UI requirement proves an endpoint gap, and if so, record it in a decision doc first. Conventional Commits with the `Co-authored-by: DeepSeek <noreply@deepseek.com>` trailer, `git add` with explicit paths only.
>
> **When it is green and deployed:** `wrangler deploy` serves the SPA from `apps/web/dist` (D2); verify the full journey in a browser (register → become organizer → create → book → cancel → my bookings), write `decisions/phase-7-spa-core.md`, update the Phase 7 row in `docs/PLAN.md` §9, and push.
>
> **Definition of done:** `npm test` green for the web app; `npx tsc -p apps/web/tsconfig.json --noEmit` clean; `npm run build -w apps/web` succeeds; the deployed Worker serves the SPA and the journey above works; decision doc and PLAN updated; tree clean; pushed to `main`.

## Things that will waste your time if you skip them

- `$HOME` is read-only → `npm install --cache "$PWD/.npm-cache"`, and every wrangler command needs `XDG_CONFIG_HOME="$PWD/.wrangler-home"`.
- `prisma migrate deploy` reads `DIRECT_URL` from `prisma.config.ts`; DNS for `*.aws.neon.tech` is broken locally, so a new migration has to go through the Neon MCP / Phase 3 hand-ledger route, not the CLI.
- The Neon HTTP adapter cannot do interactive transactions — no `$transaction(async …)`. A write that must be atomic is one statement with a CTE.
- `apps/api/prisma/schema.prisma` already has `RateLimitWindow`; do not regenerate it away.
- Registration is rate limited at 5/min, booking at 20/user/min, and failed attempts are charged. A UI session that repeatedly retries can trip either; the `429` is the limiter working.
- A booked event cannot be deleted (`409 EVENT_HAS_BOOKINGS`), and bookings cannot be deleted at all, so API fixtures accumulate. The seed is the remedy; do not try to clean up through the API.
- Bruno CLI 4.4.0 ignores `http.params` — query strings must live in the URL. A second collection run inside a minute can cascade a registration `429` into misleading `401`s; wait sixty seconds.
