# Handoff — start here in a new session

Everything below is what a fresh agent needs. `AGENTS.md` at the repo root is the durable version; this file is the *current* state and the next task.

## State at handoff

| Item | Value |
| --- | --- |
| Repo | `~/personal-projects/incubyte-assignment/gatepass` → `github.com/Goutam-11/gatepass` (public, 71 commits) |
| Deployed API | `https://gatepass.goutamkumar-sharmq.workers.dev` |
| Tests | **123 passing**, 17 files · `tsc --noEmit` clean |
| Done | Phases 0–4b: foundation, platform spike, domain rules, schema + migration, auth, rate limiting |
| Next | **Phase 5 — events CRUD, ownership, search, pagination** |
| Bruno | `gatepass-api/` covers health + auth (8 requests, 19 tests, PASS) |

Open items carried forward:

- **Neon password rotation is deferred** by the owner. The Worker still authenticates with a credential that was exposed in an earlier session transcript. Rotation = console → Roles → `neondb_owner` → Reset password → update `apps/api/.env` → `wrangler secret put DATABASE_URL`.
- **Seed script (D19)** not written: one admin, one organizer, six demo events.
- **Integration tests in CI** not wired: `test` branch `br-restless-feather-bijfnvzm` exists and is empty by design.
- **Documentation deliverables** (`README.md` at root, screenshots, `prompts/`, test report) belong to Phase 9.

## The prompt for the next session

> Continue building **Gatepass** at `~/personal-projects/incubyte-assignment/gatepass`. It is an event ticket booking system for the Incubyte assessment; phases 0–4b are complete and deployed, 123 tests pass.
>
> **Read first, in this order:** `AGENTS.md`, `docs/PLAN.md` §1 (decision table) and §4 (schema), then `decisions/phase-3-schema-and-migration.md` and `decisions/phase-4-authentication.md`.
>
> **Your task: Phase 5 — Events.** Implement, test-first, following the existing patterns in `apps/api/src/auth/*` (routes → service → repository, with `DomainError` and fake repositories in unit tests):
>
> 1. `POST /api/events` — auth + `ORGANIZER|ADMIN`; body `{ code, name, venue, category, startsAt, pricePaise, seatsTotal, imageUrl? }`; sets `organizerId` to the caller; normalises the code via `lib/eventCode.ts`; duplicate code → `409 EVENT_CODE_TAKEN` (match SQLSTATE `23505`/`P2002` structurally, see `auth/repository.ts`); `201`.
> 2. `GET /api/events` and `GET /api/events/search` — public; upcoming only (`starts_at > now()`); filters `q` (name or venue, case-insensitive), `venue`, `category`, `from`, `to`, `minPrice`, `maxPrice` in paise; both return `{ data, meta: { page, pageSize, total } }` with `pageSize` default 12, max 48; out-of-range page clamps to the last page.
> 3. `GET /api/events/mine` — auth; the caller's events.
> 4. `PUT /api/events/:id` and `DELETE /api/events/:id` — **owner or platform `ADMIN`, otherwise `403 FORBIDDEN`**.
> 5. `POST /api/events/:id/add-seats` — owner or ADMIN; `seats_total` and `seats_available` increase together, in one statement.
>
> **Tests that must exist** (write them red first, run them, then implement): the IDOR case where organizer B gets `403` on organizer A's event — the single most valuable test in the submission; case-only duplicate event codes returning `409`; `PATCH`-style partial update validation; search by each filter independently and combined; pagination boundaries (`pageSize` clamping, last page, page beyond the end); unauthenticated `401` and wrong-role `403` on every protected route.
>
> **Rules:** three commits per behaviour (`test: ... (red)` run and observed failing, `feat: ...`, `refactor: ...`), Conventional Commits with the `Co-authored-by: DeepSeek <noreply@deepseek.com>` trailer, `git add` with explicit paths only. Do not touch `routes/health.ts`, `worker.ts`, or `wrangler.jsonc` unless the phase genuinely requires it.
>
> **When it is green and deployed:** add `events/` requests to `gatepass-api/` (Bruno v4 YAML — see `decisions/tooling-api-collection.md` for the CLI invocation, which must run from inside the collection directory), write `decisions/phase-5-events.md` in the same shape as the existing phase files, update the Phase 5 row in `docs/PLAN.md` §9, and push.
>
> **Definition of done:** `cd apps/api && npx vitest run` green; `npx tsc -p apps/api/tsconfig.json --noEmit` clean; `XDG_CONFIG_HOME="$PWD/.wrangler-home" npx wrangler deploy` succeeds; the new endpoints verified with curl against the live Worker; Bruno collection green; decision doc and PLAN updated; tree clean; pushed to `main`.

## Things that will waste your time if you skip them

- `$HOME` is read-only → `npm install --cache "$PWD/.npm-cache"`, and every wrangler command needs `XDG_CONFIG_HOME="$PWD/.wrangler-home"`.
- `prisma migrate deploy` reads `DIRECT_URL` from `prisma.config.ts`; DNS works now, so use the CLI rather than the MCP route the earlier phase had to take.
- The Neon HTTP adapter cannot do interactive transactions — no `$transaction(async …)`. A write that must be atomic is one statement with a CTE.
- `apps/api/prisma/schema.prisma` already has `RateLimitWindow`; do not regenerate it away.
- Registration is rate limited at 5/min, so integration-style curls that create users repeatedly will start returning `429`. That is the limiter working.
