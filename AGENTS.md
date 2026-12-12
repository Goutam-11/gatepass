# AGENTS.md

Guidance for AI agents and humans working in this repository. Read this before changing behaviour; read [`docs/PLAN.md`](docs/PLAN.md) before changing a **decision**.

## What this is

**Gatepass** — an event ticket booking system: organizers publish events, customers book and cancel seats, inventory never oversells. Built for the Incubyte Software Craftsperson Apprentice assessment, which grades process as hard as features: visible TDD history, clean code, honest AI usage, reviewer-reproducible setup.

Public repo: `https://github.com/Goutam-11/gatepass` · Deployed API: `https://gatepass.goutamkumar-sharmq.workers.dev`

## Status

| Phase | State |
| --- | --- |
| 0 Foundation, 1 platform spike, 2 domain, 3 schema, 4 auth, 4b rate limiting | **done** |
| 5 Events CRUD + ownership + search + pagination | **done** |
| 6 Bookings (atomic seat CTE, event-delete rule) | **done** |
| 7 SPA core (router, auth shell, dashboard, booking modal) | **done** |
| 8 SPA rest (organizer console, shared pagination) | **done** |
| 9 Design pass, a11y, multi-city, admin scope | **done** |
| 10 Submission package: README, `docs/`, `prompts/`, test report | **done** |
| 10b Gap closure (recorded as `decisions/phase-10-gap-closure.md`): malformed ids, email format, dead code | **done** |

**Final state: 625 tests green — 367 API across 28 files, 258 web across 25 files — both `tsc --noEmit` clean.** (The API count fell from 375 in the gap closure: fifteen specs added for the malformed-id and email guards, twenty-three deleted with an unreachable helper — the arithmetic is in [`docs/TEST-REPORT.md`](docs/TEST-REPORT.md).) The last run, its durations and build sizes are there too. The build is complete; this file, [`docs/PLAN.md`](docs/PLAN.md) and `decisions/*` are the engineering record of how it got there.

## Stack

- **API**: Express 5 on Cloudflare Workers via the `node:http` bridge (`createServer` from `node:http`, then `handleAsNodeRequest` from `cloudflare:node` — `worker.ts` exports its own `fetch`, never the older `httpServerHandler`). Entry `apps/api/src/worker.ts`; `app.ts` is platform-free (`createApp(config)`) with a plain-Node adapter (`server.ts`) alongside. `vercel.ts` is named in `docs/PLAN.md` D3 but was never written — there is no such file, and nothing imports one.
- **Database**: Neon Postgres (Singapore) via Prisma **7.10.1 pinned** + `@prisma/adapter-neon` (`PrismaNeonHttp`). Generator is `prisma-client` with `runtime = "workerd"`.
- **Tests**: Vitest 5, unit against fakes. Integration specs against a real database are planned for CI on Neon's `test` branch and are **not committed**; [`docs/TEST-REPORT.md`](docs/TEST-REPORT.md) §8 says exactly what that leaves unproven and which live probes cover it.
- **Web**: Vite 8 + React 19 + TypeScript strict + Tailwind 4.3 (CSS-first `@theme` via `@tailwindcss/vite`), React Router 8, TanStack Query 5; `apps/web/src`.
- **API collection**: Bruno v4, OpenCollection YAML, in `gatepass-api/`.

## Commands

```bash
# install (the home directory is read-only here)
npm install --cache "$PWD/.npm-cache"

# tests / types
cd apps/api && npx vitest run
npx tsc -p apps/api/tsconfig.json --noEmit
npm test -w @gatepass/web
npx tsc -p apps/web/tsconfig.json --noEmit
npm run build -w @gatepass/web

# demo data (D19)
npm run seed            # idempotent: one admin, one organizer, nine events in four cities
npm run seed:reset      # DESTRUCTIVE: deletes every event and booking, then seeds

# local Worker (needs .dev.vars with DATABASE_URL and JWT_SECRET)
# run `npm run build:web` once first: wrangler serves apps/web/dist
XDG_CONFIG_HOME="$PWD/.wrangler-home" npx wrangler dev --port 8788
XDG_CONFIG_HOME="$PWD/.wrangler-home" npx wrangler deploy
XDG_CONFIG_HOME="$PWD/.wrangler-home" npx wrangler tail --format pretty

# migrations (needs DIRECT_URL; runs from the repo root)
npx prisma migrate deploy
npx prisma generate

# API collection, from the collection root — the CLI resolves the collection
# from the working directory, so a repo-root path argument fails
cd gatepass-api && npm_config_cache="$PWD/../.npm-cache" npx --yes @usebruno/cli@4.4.0 run --env Production
```

### Environment quirks (all encountered the hard way)

- `$HOME` is read-only: npm needs `--cache "$PWD/.npm-cache"`, wrangler needs `XDG_CONFIG_HOME="$PWD/.wrangler-home"`.
- `apps/api/.env` (gitignored) holds `DATABASE_URL` (pooled), `DIRECT_URL` (unpooled, migrations only) and `JWT_SECRET`. `.dev.vars` mirrors the first and third for `wrangler dev`. **Never read, print or commit these.**
- Worker secrets are set with `wrangler secret put DATABASE_URL` / `JWT_SECRET`.
- `wrangler dev` serves Static Assets now, so `apps/web/dist` must exist before it starts: run `npm run build:web` once after a clean clone. `npm run deploy` builds it itself. Vite (`:5173`) proxies `/api` to the Worker (`:8788`).
- DNS for `*.aws.neon.tech` comes and goes on this machine: fixed once with `resolvectl dns wlp2s0 1.1.1.1 8.8.8.8`, broken again on 2026-12-12 morning, working by the afternoon when `prisma migrate deploy` applied Phase 6's migration normally. **Probe first** (`node scripts/db-probe.mjs`): if it answers, use the CLI and let it write the ledger; if it fails, the fallback is the Neon MCP (`prepare` → verify → `complete`) **with the `_prisma_migrations` row written by hand**, or the change waits for CI. If `migrate` reports `P1001` or `fetch failed`, check DNS before suspecting the database.

## Conventions

- **TDD, visibly.** Every behaviour is three commits: `test: ... (red)` (run it, see it fail), `feat: ...` (green), `refactor: ...` (green). Never squash them; the rhythm is graded.
- **Conventional Commits**, and every AI-assisted commit ends with two blank lines then a trailer naming the tool actually used:
  `Co-authored-by: DeepSeek <noreply@deepseek.com>`
- **One behaviour per cycle.** If a test reveals the spec is wrong, fix the spec in its own `test:` commit and say so in the message.
- **Decisions are written, not remembered.** `docs/PLAN.md` holds the decision table (D1–D33) and is the contract; `decisions/*.md` holds the per-phase narrative including what went wrong. Changing a decision means amending the table in the same commit.
- **Git hygiene.** `git add <explicit paths>`, never `git add -A`. If `.git/index.lock` exists, wait and retry.
- **Errors.** Domain failures are `DomainError(code, message, status, fields?)` mapped to `{ error: { code, message, fields? } }`. Unexpected errors return a generic 500 — **never** echo `error.message`, drivers embed connection strings.

## Platform ceilings (do not re-learn these)

| Ceiling | Consequence |
| --- | --- |
| `workerd` caps PBKDF2 at **100 000** iterations | 600 000 throws `NotSupportedError` only at runtime, never in Node |
| Prisma unique violations arrive as SQLSTATE **`23505`**, not `P2002`; `instanceof` dies in bundling | Match `error.code` structurally, accept both |
| Postgres `ON DELETE RESTRICT` raises SQLSTATE **`23001` (restrict_violation)**, not `23503` (foreign_key_violation, which is what `NO ACTION` raises) | The event delete matches `23001`, `23503`, `P2003`, `P2014`; the 500 log now prints `code` and `meta` so the next driver surprise costs one request, not two deploys |
| Neon HTTP adapter has **no interactive transactions** | Every atomic write is one statement (CTE): `UPDATE ... RETURNING` + `INSERT ... SELECT` |
| Cloudflare Rate Limiting binding counts **per location** | Cannot be a global budget; rate limiting is counted in Postgres (`rate_limit_windows`) |
| Batch-insert/query latency depends on **colo placement** | `placement.mode: "smart"` in `wrangler.jsonc`; `/api/health` reports `ms`, `steps`, `colo` |
| Neon Free forbids changing `suspend_timeout_seconds` (`HTTP 412`) | First query after idle pays a compute wake |

## Rate limiting

Register `5/60 s` per IP, login `10/60 s` per IP, counted in Postgres, fail-open if the counter is unreachable. **Failed registrations are charged before validation**, so the Bruno collection's four register-family requests (register, duplicate, weak password, second organizer) spend 4 of the 5 budget per run; a second run within a minute gets a legitimate `429`, and the IDOR requests then fail as `401` because the second organizer never got a token. Booking is `20/60 s` per verified user, charged per attempt (a refused booking still spends one).

## API collection

`gatepass-api/` — Bruno v4 / OpenCollection YAML, root file `opencollection.yml`, requests are `.yml`, environments in `environments/`. Email and token are generated/captured at runtime, so no credential is committed. **Only add requests for endpoints that exist**; each phase grows the folder (`events/`, `bookings/`).

## Rules for agents

1. Read `docs/PLAN.md` §1 (decision table) and the relevant `decisions/` file before touching behaviour.
2. Write the failing test first and run it. A "red" commit that was never run is a lie.
3. Do not add API requests, README claims, or screenshots for features that are not implemented.
4. No destructive database operations (`DROP`, `TRUNCATE`, password resets) without an explicit instruction from the human, naming the target.
5. Never print secrets; never commit `.env`, `.dev.vars`, `.npm-cache`, `.wrangler-home`.
6. If two agents share the repo, partition files and use explicit `git add` paths — the index is shared and staging races corrupt commits.
