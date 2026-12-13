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
| 10b Gap closure (`decisions/phase-10-gap-closure.md`): malformed ids, email format, dead code | **done** |
| 11 Hardening (`decisions/phase-11-hardening.md`): CI gate, cron prune, login timing, SEO | **done** |
| 12 Scaling tranche (`decisions/phase-12-scale-tranche.md`): request log, edge cache, idempotent booking, one-wait pages | **done** |

**Final state: 739 tests green — 427 API across 31 files, 312 web across 35 files — both `tsc --noEmit` clean, CI green, `main` protected behind it.** The arithmetic for every change in that count is in [`docs/TEST-REPORT.md`](docs/TEST-REPORT.md); the last run, durations and build sizes are there too. This file, [`docs/PLAN.md`](docs/PLAN.md) and `decisions/*` are the engineering record.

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

# docs: every relative link, image and #anchor in the tracked Markdown
node scripts/check-docs-links.mjs

# cron prune, locally (needs dist/ built, as wrangler dev serves Static Assets)
XDG_CONFIG_HOME="$PWD/.wrangler-home" npx wrangler dev --port 8788   # then:
curl "http://127.0.0.1:8788/cdn-cgi/local/scheduled?format=json"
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
- **Decisions are written, not remembered.** `docs/PLAN.md` holds the decision table (D1–D35) and is the contract; `decisions/*.md` holds the per-phase narrative including what went wrong. Changing a decision means amending the table in the same commit.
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
| Workers Cron Triggers exist on every plan — **5 per account on Free**, 1,000 on Paid — and a cron invocation gets 15 min wall time but the plan's CPU budget (10 ms on Free) | The daily prune is one statement, so it fits; anything heavier does not. A `--dry-run` does **not** validate a cron expression: verify with the deploy output or the local endpoint |
| Neon `pg_cron` only runs while the compute is awake | Not usable as this project's scheduler: a scale-to-zero Free compute misses runs. The Worker's own `scheduled()` handler is the scheduler |

## Rate limiting

Register `5/60 s` per IP, login `10/60 s` per IP, counted in Postgres, fail-open if the counter is unreachable. **Failed registrations are charged before validation**, so the Bruno collection's four register-family requests (register, duplicate, weak password, second organizer) spend 4 of the 5 budget per run; a second run within a minute gets a legitimate `429`, and the IDOR requests then fail as `401` because the second organizer never got a token. Booking is `20/60 s` per verified user, charged per attempt (a refused booking still spends one).

## Observability

One JSON line per request from `apps/api/src/lib/requestLog.ts`: `ts`, `ray` (cf-ray), `method`, `route`
(pattern, never the path), `status`, `ms`, and when present `code` (the domain code) and `actor`/`role`.
Writes, refusals and reads slower than 500 ms are always logged; only uneventful 2xx GETs are sampled, so a
sampled-away line is never the one you needed. Nothing is spread from the request: no body, no token, no
email — a spec sends all three and asserts their absence. Read it with
`XDG_CONFIG_HOME="$PWD/.wrangler-home" npx wrangler tail --format pretty`; filter on `code` to count
refusals.

**Caching.** Public catalogue reads are cached in the Worker for 30 s (`public, s-maxage=30`) and answer
`x-gatepass-cache: hit | miss | bypass | off` — `off` means the runtime has no usable Cache API, `miss` that
the store exists but was empty. Verified live on `*.workers.dev`: `hit` happens there, and a request
carrying a token is `bypass`. Per-user reads and every mutation are `private, no-store`, and
`Authorization` always bypasses the cache. A list seat count may therefore lag by up to 30 s — the booking
form re-reads and the server enforces the truth. Do not "fix" that by caching a write.

## API collection

`gatepass-api/` — Bruno v4 / OpenCollection YAML, root file `opencollection.yml`, requests are `.yml`, environments in `environments/`. Email and token are generated/captured at runtime, so no credential is committed. **Only add requests for endpoints that exist**; each phase grows the folder (`events/`, `bookings/`).

## CI and branch protection

`main` is protected: changes land through a pull request that CI has checked. Two required contexts
— `verify` (typechecks, both suites, production build) and `docs` (the documentation link check) —
run from [`.github/workflows/ci.yml`](.github/workflows/ci.yml) on every PR. `enforce_admins` is on,
so the owner is bound by it too, and force pushes and deletion are refused. The full payload and the
read-back command are in [`docs/CI.md`](docs/CI.md).

What that means for an agent working here:

- **Branch before you commit.** `git switch -c <slice>` from an up-to-date `main`; push the branch;
  open a PR. A direct push to `main` is rejected.
- **A red commit in a PR is expected and fine** — the repo commits red before green. A red commit on
  `main` is not, because nothing can merge red: the gate is `strict`, so the PR must be green
  against current `main` before it lands.
- **Do not squash the TDD rhythm.** Merge with `--merge` or `--rebase`; `--squash` erases the
  red → green evidence the assessment grades.
- **CI needs no secrets** — both suites are hermetic. Adding a job that talks to a database means
  adding a secret, which means it will not run on fork PRs; `docs/CI.md` explains the shape.

## Rules for agents

1. Read `docs/PLAN.md` §1 (decision table) and the relevant `decisions/` file before touching behaviour.
2. Write the failing test first and run it. A "red" commit that was never run is a lie.
3. Do not add API requests, README claims, or screenshots for features that are not implemented.
4. No destructive database operations (`DROP`, `TRUNCATE`, password resets) without an explicit instruction from the human, naming the target.
5. Never print secrets; never commit `.env`, `.dev.vars`, `.npm-cache`, `.wrangler-home`.
6. If two agents share the repo, partition files, wrap each `git add <paths> && git commit` in one
   `flock .git/gatepass-commit.lock sh -c '...'`, and write the message to a file first — an apostrophe
   inside the quoted heredoc truncates the message, and the shared index lets one agent's `add` land in
   another's commit.
7. Do not push `main`. Work on a branch and open a pull request; the gate is required status checks
   `verify` and `docs` (`docs/CI.md`).
