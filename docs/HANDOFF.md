# Handoff — start here in a new session

Everything below is what a fresh agent needs. `AGENTS.md` at the repo root is the durable version; this file is the *current* state and the next task.

## State at handoff

| Item | Value |
| --- | --- |
| Repo | `~/personal-projects/incubyte-assignment/gatepass` → `github.com/Goutam-11/gatepass` (public, 110 commits) |
| Deployed API | `https://gatepass.goutamkumar-sharmq.workers.dev` |
| Tests | **261 passing**, 22 files · `tsc --noEmit` clean |
| Done | Phases 0–5: foundation, platform spike, domain rules, schema + migration, auth, rate limiting, events CRUD + ownership + search + pagination (independent verifier pass included) |
| Next | **Phase 6 — bookings (atomic seat CTE), starting with the event-delete vs bookings decision** |
| Bruno | `gatepass-api/` covers health, auth and events (46 requests, 133 tests, PASS, net-zero per run) |

Open items carried forward:

- **Neon password rotation is deferred** by the owner. The Worker still authenticates with a credential that was exposed in an earlier session transcript. Rotation = console → Roles → `neondb_owner` → Reset password → update `apps/api/.env` → `wrangler secret put DATABASE_URL`.
- **Seed script (D19)** not written: one admin, one organizer, six demo events. The live catalogue holds four events from the collection's two early runs; every run is now net-zero, and the seed replaces them in Phase 9.
- **Integration tests in CI** not wired: `test` branch `br-restless-feather-bijfnvzm` exists and is empty by design.
- **Documentation deliverables** (`README.md` at root, screenshots, `prompts/`, test report) belong to Phase 9.
- **Event delete vs bookings is undecided.** `bookings.event_id` is `onDelete: Cascade`, so `DELETE /api/events/:id` will delete confirmed bookings once Phase 6 creates them. Decide in Phase 6: refuse the delete with `409`, or make the constraint restrictive and translate that to a domain error. The current behaviour is safe only because there are no bookings yet.

## The prompt for the next session

> Continue building **Gatepass** at `~/personal-projects/incubyte-assignment/gatepass`. It is an event ticket booking system for the Incubyte assessment; phases 0–5 are complete and deployed, 261 tests pass, and the Bruno collection is green against production (46 requests, 133 tests).
>
> **Read first, in this order:** `AGENTS.md`, `docs/PLAN.md` §1 (decision table), §3.3 (single-writer rule) and §5.7–5.10, then `decisions/phase-5-events.md`, `decisions/phase-4b-rate-limiting.md` and `decisions/phase-3-schema-and-migration.md`.
>
> **Decide first: may an event with confirmed bookings be deleted?** `bookings.event_id` is `onDelete: Cascade` today. Phase 5 has no bookings to protect, so this was recorded rather than fixed. Pick either a `409` refusal in the delete path or a restrictive constraint plus a domain error, write the decision into `docs/PLAN.md` §1/§3.3 and `decisions/phase-6-bookings.md`, and make the code match before writing the booking flows.
>
> **Your task: Phase 6 — Bookings.** `add-seats` already landed in Phase 5; §9's Phase 6 row is stale on that point. Implement, test-first, following the patterns in `apps/api/src/events/*` (routes → service → repository, `DomainError`, fake repositories):
>
> 1. `POST /api/events/:id/book { tickets }` — auth; validate `1 ≤ tickets ≤ 10` per request and `tickets ≤ seats_available`; one statement (`UPDATE … RETURNING` feeding `INSERT … SELECT`) in `bookings/booking.sql.ts`; snapshot `total_paise = price_paise × tickets`; `0 rows → 409 EVENT_NOT_BOOKABLE`.
> 2. `POST /api/bookings/:id/cancel` — auth, owner only; one statement that marks the booking cancelled and restores seats, with `status = 'confirmed'` and `starts_at > now()` inside the same predicate; `0 rows → 409 NOT_CANCELLABLE`.
> 3. `GET /api/bookings/me` — auth; the caller's bookings joined to their event, newest first.
>
> **Tests that must exist** (write them red first, run them, then implement): two parallel bookings for the last seat yield exactly one `201` and one `409`, with seats never negative; a double-cancel cannot double-credit seats; booking a past event and over-booking are both `409`; a non-owner cannot cancel; `401` without a token. The atomicity test is the point of the phase — if it cannot run locally against the Neon HTTP adapter, say so and put it in the CI integration suite rather than faking it.
>
> **Rules:** three commits per behaviour (`test: ... (red)` run and observed failing, `feat: ...`, `refactor: ...`), Conventional Commits with the `Co-authored-by: DeepSeek <noreply@deepseek.com>` trailer, `git add` with explicit paths only. Do not touch the auth or events modules unless the phase genuinely requires it; the inventory rule in §3.3 is the contract.
>
> **When it is green and deployed:** add `bookings/` requests to `gatepass-api/` (Bruno v4 YAML — see `decisions/tooling-api-collection.md` for the CLI invocation, which must run from inside the collection directory), write `decisions/phase-6-bookings.md` in the same shape as the existing phase files, update the Phase 6 row in `docs/PLAN.md` §9, and push.
>
> **Definition of done:** `cd apps/api && npx vitest run` green; `npx tsc -p apps/api/tsconfig.json --noEmit` clean; `XDG_CONFIG_HOME="$PWD/.wrangler-home" npx wrangler deploy` succeeds; the new endpoints verified with curl against the live Worker; Bruno collection green; decision doc and PLAN updated; tree clean; pushed to `main`.

## Things that will waste your time if you skip them

- `$HOME` is read-only → `npm install --cache "$PWD/.npm-cache"`, and every wrangler command needs `XDG_CONFIG_HOME="$PWD/.wrangler-home"`.
- `prisma migrate deploy` reads `DIRECT_URL` from `prisma.config.ts`; DNS works now, so use the CLI rather than the MCP route the earlier phase had to take.
- The Neon HTTP adapter cannot do interactive transactions — no `$transaction(async …)`. A write that must be atomic is one statement with a CTE.
- `apps/api/prisma/schema.prisma` already has `RateLimitWindow`; do not regenerate it away.
- Registration is rate limited at 5/min, so integration-style curls that create users repeatedly will start returning `429`. That is the limiter working, not a bug.
- Bruno CLI 4.4.0 ignores `http.params` — query strings must live in the URL. A second collection run inside a minute can cascade a registration `429` into misleading `401`s; wait sixty seconds.
