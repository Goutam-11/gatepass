# Handoff — start here in a new session

Everything below is what a fresh agent needs. `AGENTS.md` at the repo root is the durable version; this file is the *current* state and the next task.

## State at handoff

| Item | Value |
| --- | --- |
| Repo | `~/personal-projects/incubyte-assignment/gatepass` → `github.com/Goutam-11/gatepass` (public, 147 commits, `main` clean and pushed) |
| Deployed API | `https://gatepass.goutamkumar-sharmq.workers.dev` — Worker version `9b16150a` |
| Tests | **323 passing**, 26 files · `tsc --noEmit` clean |
| Done | Phases 0–6: foundation, platform spike, domain rules, schema + migrations (3), auth, rate limiting, events, bookings (book, cancel, `/me`, event-delete rule), plus the verifier pass and the delete-vs-book race fix |
| Next | **Phase 7 — SPA core: router, auth shell, dashboard, URL-synced filters, booking modal** |
| Bruno | `gatepass-api/` covers health, auth, events and bookings: 68 requests, 193 tests, PASS against production |
| Live catalogue | **22 upcoming events, all fixtures** (Phase 5 + verifier + probe + collection runs). A booked event cannot be deleted and bookings cannot be deleted, so API fixtures accumulate |
| Web app | **does not exist yet** — no `apps/web/`, no `packages/shared/`, no `assets` block in `wrangler.jsonc` (it is commented there, ready) |

Open items carried forward:

- **Seed script (D19) — do this first in Phase 7.** One admin, one organizer, six future demo events, idempotent `npm run seed`. The 22 live fixtures are not a demo catalogue, and cleaning them through the API is impossible by design.
- **Integration tests in CI** not wired: `test` branch `br-restless-feather-bijfnvzm` exists and is empty. The parallel-booking race is the first spec that belongs there, and it is the one guarantee that only the live database can prove.
- **Neon password rotation is deferred** by the owner. The Worker still authenticates with a credential exposed in an earlier session transcript. Rotation = console → Roles → `neondb_owner` → Reset password → update `apps/api/.env` → `wrangler secret put DATABASE_URL`.
- **Documentation deliverables** (`README.md` at root, screenshots, `prompts/`, `docs/test-report.md`) belong to Phase 9.

Closed, so nobody re-does it: the delete-vs-book race. `bookings_event_id_fkey` is `ON DELETE RESTRICT` (migration `20261212091500_bookings_restrict`, applied with the CLI), and the adapter translates the refusal. The code that arrives is SQLSTATE **`23001`**, not `23503` — see the platform-ceilings table in `AGENTS.md`.

## The prompt for the next session

> Continue building **Gatepass** at `~/personal-projects/incubyte-assignment/gatepass`. It is an event ticket booking system for the Incubyte assessment; phases 0–6 are complete and deployed, 323 tests pass, and the Bruno collection is green against production (68 requests, 193 tests).
>
> **Read first, in this order:** `AGENTS.md`, `docs/PLAN.md` §1 (decision table), §3.3 (single-writer rule), §7 (UI spec — this phase implements it), §9 and §10, then `decisions/phase-6-bookings.md` and `decisions/phase-5-events.md`.
>
> **Do this first: the D19 seed.** The live catalogue holds 22 fixture events and cannot be cleaned through the API (a booked event cannot be deleted; bookings cannot be deleted at all). Write an idempotent `npm run seed` — one admin, one organizer, six future events with `imageUrl`s and realistic Jaipur venues — and run it before any screenshot. Use the service/repository layer, not raw SQL, unless a table genuinely needs a bypass.
>
> **Your task: Phase 7 — SPA core.** `apps/web/` does not exist. D20 fixes the stack: Vite + React 19 + TypeScript strict + Tailwind 4.3 (CSS-first `@theme` via `@tailwindcss/vite`), React Router, TanStack Query 5; npm workspaces already list `apps/*` and `packages/*`, so the app slots in. Build:
>
> 1. **Router + auth shell** — register, login, become-organizer. The JWT lives in `localStorage` (D7) and goes as `Authorization: Bearer <token>`. A `401` redirects to `/login?returnTo=<path>`. Role-gated routes render the organizer console for `ORGANIZER`/`ADMIN` and a “Become an organizer” call for `USER` (§7.4), which returns a **fresh token** that must replace the stored one.
> 2. **Dashboard `/`** — cards from `GET /api/events` (`{ data, meta }`), `imageUrl` with the deterministic category-coloured placeholder when absent or broken (D30), and the filters `q`, `venue`, `category`, `from`, `to`, `minPrice`, `maxPrice` plus `page`/`pageSize`, debounced and URL-synced (D21, D28). Sold-out and already-started events are listed but unbookable, with the reason shown; render the loading, empty, error and 401 states in §7.5.
> 3. **Booking modal** — ticket stepper capped at `min(10, seatsAvailable)`; live total from `pricePaise × tickets`; `POST /api/events/:id/book { tickets }`; a `409 EVENT_NOT_BOOKABLE` re-renders inline (“Only N seats left — adjust your tickets.”); success replaces the modal with a confirmation and a link to `/bookings`.
> 4. **My bookings `/bookings`** if the three items above are green: `GET /api/bookings/me`, each row showing the event, tickets, total, status pill, and a cancel action only when cancellable (§7.3).
>
> **API facts the UI can rely on** (do not reverse-engineer these):
> - Same origin, no CORS (D2). Every list is `{ data, meta: { page, pageSize, total } }`; `pageSize` 1–48 (default 12), a page past the end clamps to the last one.
> - Errors are `{ error: { code, message, fields? } }`. Booking: `400 TICKET_INVALID_COUNT`/`TICKET_LIMIT`, `409 EVENT_NOT_BOOKABLE`, `429 RATE_LIMITED` (20 bookings per user per minute, `Retry-After: 60`). Cancel: `409 NOT_CANCELLABLE` (already cancelled, started, not yours, unknown). Events: `403 FORBIDDEN` (not the owner), `409 EVENT_CODE_TAKEN`, `409 EVENT_HAS_BOOKINGS`.
> - Dates are ISO-8601 UTC on the wire; render in `Asia/Kolkata` through one `formatIST` helper (D15). Money is integer paise; render `₹` with `en-IN` (D14).
> - Booking is open to any authenticated role, not just `USER`.
>
> **Tests that must exist** (Vitest + Testing Library, the three in §10): the stepper's upper bound, disabled states for sold-out and started events, and filter → URL sync. Mock the API with `fetch` stubs or MSW — no test may depend on the live Worker.
>
> **Dev wiring, which is where this phase goes wrong:** `wrangler dev` serves the Worker on `:8788` and needs `.dev.vars`; the Vite dev server needs a `/api` proxy to it, because the design is same-origin and there is no CORS. For production, uncomment the `assets` block in `wrangler.jsonc` (`directory: "./apps/web/dist"`, `not_found_handling: "single-page-application"`, `run_worker_first: ["/api/*"]`) and make `wrangler deploy` build or at least precede the web build — the API must keep answering.
>
> **Rules:** TDD with the three-commit rhythm (`test: … (red)` observed failing, `feat: …`, `refactor: …`), Conventional Commits with the `Co-authored-by: DeepSeek <noreply@deepseek.com>` trailer, explicit-path `git add`. Do not change `apps/api` unless a UI requirement proves an endpoint gap — if it does, record the decision in `docs/PLAN.md` first and follow the same rhythm. Do not touch `routes/health.ts` or `worker.ts` beyond what the assets wiring genuinely needs.
>
> **When it is green and deployed:** `wrangler deploy` must serve the SPA and the API from the same host; walk the journey in a browser (register → become organizer → create an event → book → cancel → my bookings); write `decisions/phase-7-spa-core.md`; update the Phase 7 row in `docs/PLAN.md` §9; push.
>
> **Definition of done:** `npm test` green for the web app; `npx tsc -p apps/web/tsconfig.json --noEmit` clean; `npm run build -w @gatepass/web` succeeds; the deployed Worker serves the SPA and the journey above works; the seed has run and the dashboard shows six real events; decision doc and PLAN updated; tree clean; pushed to `main`.

## Things that will waste your time if you skip them

- `$HOME` is read-only → `npm install --cache "$PWD/.npm-cache"` for every install, and every wrangler command needs `XDG_CONFIG_HOME="$PWD/.wrangler-home"`.
- **Probe the database before relying on the migration CLI**: `node scripts/db-probe.mjs`. DNS for `*.aws.neon.tech` worked on 2026-12-12 afternoon (when the last migration applied cleanly through `prisma migrate deploy`) and failed the same morning. If it answers, use the CLI and let it write `_prisma_migrations`; if not, the fallback is the Neon MCP (`prepare` → verify → `complete`) with the ledger row written by hand, or wait for CI.
- The Neon HTTP adapter cannot do interactive transactions — no `$transaction(async …)`. A write that must be atomic is one statement with a CTE, and the two seat-moving statements are in `apps/api/src/bookings/booking.sql.ts`.
- A booked event cannot be deleted (`409 EVENT_HAS_BOOKINGS`) and a booking cannot be deleted at all, so **API fixtures are permanent**. That is why the seed comes first and why a demo-event reset needs SQL or a fresh Neon branch, with the owner's say-so.
- Rate limits are real and charged per attempt: registration 5/min/IP, login 10/min/IP, booking 20/min/user. A UI that retries in a loop will trip them; a `429` with `Retry-After: 60` is the limiter working.
- Bruno CLI 4.4.0 ignores `http.params` — query strings must live in the URL. A second collection run inside a minute cascades a registration `429` into misleading `401`s; wait sixty seconds.
- `apps/api/prisma/schema.prisma` must not lose `RateLimitWindow`, and `npm install` runs `prisma generate` — if the generated client looks stale after a schema change, run `npx prisma generate` explicitly.
