# Operations

Running, deploying, migrating and diagnosing Gatepass. This documents the
commands and the environment quirks that were learned the hard way in this
repository; it does not contain secret values.

## 1. What is deployed

| Piece | Where |
| --- | --- |
| SPA + API | one Cloudflare Worker, `gatepass`, at `https://gatepass.goutamkumar-sharmq.workers.dev` |
| Static assets | `apps/web/dist`, served by the Worker's Static Assets binding; unknown non-`/api` paths fall back to `index.html` for React Router |
| API | Express 5 behind the `cloudflare:node` bridge (`createServer` from `node:http` + `handleAsNodeRequest`), entry `apps/api/src/worker.ts` |
| Database | Neon Postgres, Singapore (`ap-southeast-1`), pooled connection at runtime, direct connection for migrations |
| Logs | Workers observability is enabled in `wrangler.jsonc`; `wrangler tail` streams the same events |
| Bindings | `DATABASE_URL` and `JWT_SECRET` Worker secrets; two native rate-limit bindings are declared but deliberately not wired (see §11) |

One origin serves both halves (D2), so there is no CORS configuration and every
SPA request is a same-origin `/api` path.

## 2. Environment facts

| Fact | Consequence |
| --- | --- |
| `$HOME` is read-only on this machine | npm needs the repository cache (`--cache "$PWD/.npm-cache"`, already set in `.npmrc`); wrangler needs `XDG_CONFIG_HOME="$PWD/.wrangler-home"` because it persists auth under the config home and `WRANGLER_HOME` is ignored |
| `/tmp` is a small tmpfs with a quota | browser/screenshot sessions can fill it (`EDQUOT`) and then no process starts; clear `/tmp/dsh-workspace-changes-*` and `/tmp/playwright*` if a command fails with a write error |
| DNS for `*.aws.neon.tech` is intermittent | `P1001` / `fetch failed` usually means the resolver, not the database; probe before diagnosing (§6.3) |
| No Docker, no `psql` | all database work goes through the Neon HTTP endpoint or the Prisma CLI |
| Node 24.18.0, npm 12.2.0 | `process.loadEnvFile` is available; the repo engines field requires Node >= 22.18.0 |

Local processes:

```bash
# one-time: the Worker serves dist/, so it must exist
npm run build -w @gatepass/web

# terminal A — Worker on :8788 (needs .dev.vars)
XDG_CONFIG_HOME="$PWD/.wrangler-home" npx wrangler dev --port 8788

# terminal B — Vite dev server on :5173, proxying /api to :8788
npm run dev -w @gatepass/web
```

Do not run two front-end processes at once on this machine; a session has been
lost to two prototypes plus two agents plus a preview server on 7.5 GB.

## 3. Deploy

```bash
XDG_CONFIG_HOME="$PWD/.wrangler-home" npm run deploy
```

The root `deploy` script is:

```json
"deploy": "npm run build -w @gatepass/web && wrangler deploy"
```

It type-checks and builds the SPA first (so `apps/web/dist` always exists), then
uploads the Worker, the assets and the bindings. Wrangler must run with
`XDG_CONFIG_HOME` pointing at a writable directory or authentication cannot be
persisted. A deploy does not run migrations; run those separately (§6) when the
schema changed.

After deploying, verify:

```bash
curl -s https://gatepass.goutamkumar-sharmq.workers.dev/api/health
# {"ok":true,"db":"ok","ms":67,"queries":1,"steps":[67],"colo":"SIN"}

XDG_CONFIG_HOME="$PWD/.wrangler-home" npx wrangler versions list
```

`wrangler versions list` prints the ten most recent Worker versions with their
ids; the current one is the deployment record to quote in an incident. The live
version on 2026-12-13 is **`289248a1-78c3-45d4-becf-bd1440995611`**,
created `2026-12-12T19:53:27.421Z`, serving 100% of traffic — the deploy that carried the
phase-10b fixes (malformed ids answering `404`, registration refusing a
malformed email). The version it replaced, `428bb2f8-d2dd-44b8-be46-30ee25a66201`,
is the one `docs/HANDOFF.md` records as current at handoff; `wrangler rollback`
returns to it if the new one misbehaves.

Do not redeploy for documentation changes. Docs do not affect the Worker, and
`npm run deploy` rebuilds and re-uploads the SPA.

## 4. Worker secrets

The Worker reads two secrets. Neither is ever bundled, logged by the deployment,
or committed.

```bash
XDG_CONFIG_HOME="$PWD/.wrangler-home" npx wrangler secret put DATABASE_URL
XDG_CONFIG_HOME="$PWD/.wrangler-home" npx wrangler secret put JWT_SECRET

# names only, no values
XDG_CONFIG_HOME="$PWD/.wrangler-home" npx wrangler secret list
```

| Secret | Value | Notes |
| --- | --- | --- |
| `DATABASE_URL` | Neon **pooled** connection string (host contains `-pooler`) | The HTTP driver opens a new request per query; a direct string exhausts Neon's connection budget. `sslmode=require`. |
| `JWT_SECRET` | HS256 signing key, generated with `openssl rand -base64 48` | The API refuses to mount the auth/event/booking routers when it is empty, so a missing secret shows up as 404s rather than a crash. |

Secrets are applied by Wrangler to the Worker; no rebuild is needed because they
are runtime bindings, not build inputs.

For local runs:

| File | Used by | Contents (names only) |
| --- | --- | --- |
| `.dev.vars` (repo root, gitignored) | `wrangler dev` | `DATABASE_URL` (pooled), `JWT_SECRET` |
| `apps/api/.env` (gitignored) | Prisma CLI, `scripts/seed.mjs`, `scripts/db-probe.mjs` | `DATABASE_URL` (pooled), `DIRECT_URL` (direct), `JWT_SECRET` |
| `.env.example`, `.dev.vars.example` (committed) | humans | the same names with placeholder values |

Never read, print or commit the real values. The 500 handler never echoes a
driver message to the client because Neon errors can embed the connection string;
the detail is written to the Worker log instead (see §9).

## 5. Rate limiting in production

Register 5/60 s per IP, login 10/60 s per IP, booking 20/60 s per verified user.
The counters live in Postgres (`rate_limit_windows`), one atomic upsert per
request, so the budget is global rather than per Cloudflare location. The limiter
fails open: if the counter is unreachable the request proceeds and the failure is
logged.

Operational consequences:

- A failed registration is charged before validation, and a refused booking
  still spends an attempt. A second Bruno run inside one minute gets a legitimate
  `429` on its register-family requests.
- `rate_limit_windows` accumulates one row per key per window. It is indexed on
  `window_start`, and a Cron Trigger deletes rows older than 24 hours every day
  at 03:17 UTC (see §6.5). Pruning is automatic and needs no operator action; on
  a shared or restored database, delete rows by hand only with explicit
  instruction naming the target.
- Both budgets are 60-second fixed windows, so `Retry-After` is a flat 60 s.

## 6. Database and migrations

### 6.1 Configuration

`prisma.config.ts` at the repo root supplies the migration URL:

```ts
export default defineConfig({
  schema: "apps/api/prisma/schema.prisma",
  datasource: {
    // Migrations need a single direct connection; PgBouncer in transaction mode
    // holds Prisma's advisory lock and fails with P1002 if you migrate pooled.
    url: process.env.DIRECT_URL ?? process.env.DATABASE_URL ?? "",
  },
});
```

It loads `apps/api/.env` when present, then falls back to the ambient
environment. `DIRECT_URL` is required in practice: migrating through the pooled
URL fails with `P1002`.

### 6.2 Commands

Run from the repository root:

```bash
npx prisma migrate deploy      # apply committed migrations
npx prisma migrate status      # compare the ledger with the migrations directory
npx prisma generate            # regenerate the workerd client (also runs on install)
```

Migration history as committed:

| Migration | Purpose |
| --- | --- |
| `20261211124000_init` | users, events, bookings, enums, indexes, CHECK constraints |
| `20261211134909_rate_limit_windows` | the Postgres rate-limit counter |
| `20261212091500_bookings_restrict` | `bookings_event_id_fkey` becomes `ON DELETE RESTRICT` (D31) |
| `20261212171612_add_event_city` | `events.city` plus its index, backfilled from venue |

### 6.3 The DNS probe (always run this first)

```bash
node scripts/db-probe.mjs
```

It reads `DATABASE_URL` from `apps/api/.env` (or the environment), runs two
metadata queries, and redacts any `postgresql://…` string before printing an
error. Output from this machine while writing this document:

```text
ok  db=neondb  user=neondb_owner  pg=18.7 (1a43115)  public_tables=5
```

`public_tables=5` covers `users`, `events`, `bookings`, `rate_limit_windows` and
`_prisma_migrations`. If the probe answers, the resolver and the database are
reachable and `prisma migrate deploy` will write the ledger itself. If it fails,
the message is redacted; check DNS before suspecting the database:

- `P1001: Can't reach database server` and `fetch failed` are the DNS symptoms.
- A past fix was `resolvectl dns wlp2s0 1.1.1.1 8.8.8.8`; it has broken again
  since, so treat it as transient.
- `dig @1.1.1.1 <endpoint-host>` answering while the system resolver does not is
  the same diagnosis.

### 6.4 Fallback: apply through the Neon MCP, then write the ledger by hand

Use this only when the CLI cannot reach the database and the change cannot wait
for CI. It is what Phase 3 and the Phase 6 `RESTRICT` migration did.

1. `prepare_database_migration` applies the SQL to a throwaway branch.
2. Verify on that branch: tables, columns, constraints, and the behaviour the
   migration is meant to change (Phase 3 proved the oversell CHECK rejects with
   SQLSTATE `23514`; Phase 6 proved `confdeltype = r` and that a booked-event
   delete is refused with both rows intact).
3. `complete_database_migration` promotes it to the target branch and deletes
   the temporary branch.

Applying DDL outside the CLI leaves **no ledger row**, so `prisma migrate status`
would report the migration as pending against a database that already has it,
and the next `deploy` would fail on `CREATE TABLE`. The row must be written by
hand, after the DDL, using the SHA-256 of the migration file as the checksum:

```sql
INSERT INTO _prisma_migrations
  (id, checksum, finished_at, migration_name, logs, rolled_back_at, started_at, applied_steps_count)
VALUES
  (gen_random_uuid()::text, '<sha256-of-migration.sql>', now(),
   '20261211124000_init', NULL, NULL, now(), 20);
```

The ledger's columns, read from the live database, are:
`id`, `checksum`, `finished_at`, `migration_name`, `logs`, `rolled_back_at`,
`started_at`, `applied_steps_count`. Its four rows and step counts at the time of
writing:

```text
20261211124000_init            steps=20 rolled_back=false
20261211134909_rate_limit_windows steps=1  rolled_back=false
20261212091500_bookings_restrict  steps=1  rolled_back=false
20261212171612_add_event_city     steps=1  rolled_back=false
```

The Phase 3 row was hand-written for `20261211124000_init` with checksum
`74f57ffa…` and 20 applied steps; when DNS returned, `prisma migrate status`
recomputed the checksum, agreed, and answered "Database schema is up to date!".
That agreement is the only acceptable verification of the shortcut. Do not
hand-write a ledger row for a migration the CLI actually applied.

### 6.5 Scheduled maintenance: the daily rate-limit window prune

`rate_limit_windows` grows by one row per bucket per 60-second window (§5) and
never shrinks on its own. A Cron Trigger on the same Worker deletes the rows
that can no longer matter:

| | |
| --- | --- |
| Schedule | `17 3 * * *` — 03:17 UTC, daily (`wrangler.jsonc` → `triggers.crons`) |
| Cutoff | `now - 24 h` (`PRUNE_GRACE_MS` in `apps/api/src/worker.ts`) |
| Deletes | `DELETE FROM rate_limit_windows WHERE window_start < <cutoff>` — one statement, one table (`apps/api/src/lib/rateLimitPrune.ts`) |
| Success log | `[cron] rate_limit_windows pruned: deleted=<n> cutoff=<iso>` |
| Failure log | `[cron] rate_limit_windows prune failed: cutoff=<iso> -> <error>` at error level, connection string redacted |

Why a day of grace on a 60-second window: the margin is capacity, not
correctness. Even two missed runs cannot touch a window a live request is still
using, so a failed night costs a little table growth and nothing else.

**Failure policy: log and do not retry** (`controller.noRetry()`). A database
unreachable at 03:17 must not become a retry storm, and the job is idempotent
and due again 24 hours later. The opposite failure is treated as the worse one:
every run logs its deleted count and the cutoff, so a silent no-op cannot pass
for a successful prune. A missing `DATABASE_URL` secret fails the same way,
loudly.

Running and observing it:

- **It is not live until deployed.** `triggers.crons` ships with the Worker
  version: `wrangler deploy` publishes it, and Cloudflare can take up to
  15 minutes to propagate a new or changed schedule. `wrangler deploy
  --dry-run` prints the triggers block without touching production.
- **Dashboard:** Workers & Pages → `gatepass` → **Cron Triggers** for the
  schedule, and **Logs** (or `wrangler tail`) filtered to the scheduled event
  for the one line per run. Observability is enabled in `wrangler.jsonc`.
- **Locally:** `wrangler dev` exposes a cron endpoint that invokes the handler
  on demand:

  ```bash
  npm run build:web     # wrangler dev serves apps/web/dist
  XDG_CONFIG_HOME="$PWD/.wrangler-home" npx wrangler dev --port 8788
  # in a second terminal, while it runs:
  curl "http://127.0.0.1:8788/cdn-cgi/local/scheduled?format=json"
  ```

  The request runs the real handler against the `DATABASE_URL` in `.dev.vars`,
  so it deletes rows older than 24 hours in whatever database that file names —
  point it at development, never at production.

Plan limits (checked 2026-12-13): Cron Triggers are available on every plan,
5 per account on Free and 1,000 on Paid. A cron invocation gets 10 ms of CPU on
Free (inside the free CPU limit) and 5 minutes on Paid, with 15 minutes of wall
time — see
[Cloudflare Workers limits](https://developers.cloudflare.com/workers/platform/limits/).
This deployment already needs Workers Paid for PBKDF2 (§11), and one DELETE plus
one client construction is far inside either budget.

The statement is spec'd in `apps/api/tests/unit/rateLimitPrune.test.ts` — one
table, the `window_start` predicate, the bound cutoff, the returned count. The
`scheduled` handler itself has no unit harness: its wiring is verified by
`wrangler deploy --dry-run` and by the local cron endpoint above.

## 7. Rollback

Worker code and assets roll back by version. The database does not.

```bash
# find the version to return to (10 most recent)
XDG_CONFIG_HOME="$PWD/.wrangler-home" npx wrangler versions list

# roll the Worker (code + assets + bindings for that version) back
XDG_CONFIG_HOME="$PWD/.wrangler-home" npx wrangler rollback <version-id>
```

What a Worker rollback does and does not do:

- It restores the previous Worker version, including its static assets. It does
  not touch the database schema, the data, the secrets, or the Neon branch.
- Prisma migrations are forward-only. There are no down migrations in
  `apps/api/prisma/migrations/`; reverting a schema change means writing a new,
  compensating migration and deploying it, not rolling the database back.
- Rolling the code back while the schema has moved forward is safe only if the
  older code tolerates the new columns; additive changes (the city column) do.
  Destructive changes would not, so do not combine them with a code rollback.
- Restoring a Neon branch to an earlier point in time is a separate, destructive
  operation and requires the owner's explicit instruction naming the target.

## 8. Tailing logs

```bash
XDG_CONFIG_HOME="$PWD/.wrangler-home" npx wrangler tail --format pretty
XDG_CONFIG_HOME="$PWD/.wrangler-home" npx wrangler tail --format json
```

Workers observability is enabled in `wrangler.jsonc` (`"observability": { "enabled": true }`).
The events worth knowing:

- `unhandled error on <METHOD> <path> -> <name>: <message> [code=…] [meta=…]` —
  the generic 500 handler. `code` and `meta` are printed structurally because
  three times the code production raised was not the documented one.
- `rate limit counter unavailable; allowing request -> …` — the fail-open path.
  A burst of these means the database, not the limiter, is the problem.
- `rate limiter failed; allowing the request -> …` — the middleware's fail-open
  path.

Tail output can contain driver detail, and Neon's driver can embed the connection
string in an error message. Treat tail output as sensitive: do not paste it into
issues, chat, or a commit. The client never receives that detail; the response is
always the generic 500 envelope.

## 9. `/api/health`

`GET /api/health` is public, read-only, and implemented in
`apps/api/src/routes/health.ts`.

| Field | Meaning |
| --- | --- |
| `ok` | `true` only when the database probe answered |
| `db` | `"ok"`, `"unreachable"` (query threw), or `"unconfigured"` (no `DATABASE_URL`) |
| `ms` | wall-clock time for the whole handler |
| `queries` | how many probe queries were requested and run (1-5) |
| `steps` | milliseconds per probe query, in order |
| `colo` | the Cloudflare location that served the request, when the runtime exposes `request.cf` |

Status codes: `200` with `ok: true` when the probe succeeds; `503` with
`{ "ok": false, "db": "unconfigured" }` or `{ "ok": false, "db": "unreachable", "steps": [...] }`
otherwise. `?queries=n` is clamped to 1-5 and exists to separate first-query cost
(connection, compute wake, compiler init) from the warm path; the health route
itself is not rate-limited.

Typical readings on the deployed Worker: warm `ms` in the tens, first query after
Neon Free suspends the compute paying a wake. `colo: "SIN"` next to a warm
`steps` value means Smart Placement is co-locating the Worker with the database;
a distant colo shows up as hundreds to thousands of milliseconds per step.

## 9a. Reading the logs

Every request leaves one JSON line, written by `apps/api/src/lib/requestLog.ts` and mounted in `app.ts`
before the body parser (a rejected body is still a request worth seeing):

```json
{"ts":"2026-12-13T19:41:02.114Z","ray":"8f2c1d4e5b6a7c8d-SIN","method":"POST","route":"/api/events/:id/book","status":409,"ms":78,"code":"EVENT_NOT_BOOKABLE","actor":"0b6f…","role":"USER"}
```

| Field | Meaning |
| --- | --- |
| `ray` | Cloudflare's `cf-ray`. Quote it to a user and it matches the dashboard and `wrangler tail` |
| `route` | The **pattern**, never the path, so fifty thousand event ids do not fragment a query |
| `code` | The domain code the response carried (`EVENT_NOT_BOOKABLE`, `RATE_LIMITED`, …) — absent on success |
| `actor`, `role` | The verified user's id and role. Never the email, never a token |
| `ms` | Wall time of the request |

**What is always logged:** every write, every response with a status ≥ 400, and any read slower than
500 ms. **What is sampled:** only uneventful 2xx GETs (default: all of them; the sampler exists so a busy
deployment can set a rate without ever hiding a refusal). Nothing is spread from the request, so a body, a
password or an `Authorization` header cannot reach a line — a spec sends all three and asserts their
absence.

Read it live:

```bash
XDG_CONFIG_HOME="$PWD/.wrangler-home" npx wrangler tail --format pretty
# count refusals by code over a window
XDG_CONFIG_HOME="$PWD/.wrangler-home" npx wrangler tail --format json \
  | jq -r 'select(.logs[0].message | startswith("{")) | .logs[0].message | fromjson | .code // "ok"' \
  | sort | uniq -c
```

The queries worth having: refusals by `code` (how many people hit a sold-out event?), 5xx by `route`,
p99 by `route` from `ms`, and `actor` counts for the rate limiter's behaviour.

**Is the cache working?** Every public read answers `x-gatepass-cache`: `hit`, `miss`, `bypass` (a token
was sent, so the cache was not consulted) or `off` (no usable Cache API in this runtime). Cloudflare
documents functional cache operations for Workers on custom domains and says nothing about `*.workers.dev`,
so this was measured rather than assumed:

```bash
curl -sD- -o /dev/null 'https://gatepass.goutamkumar-sharmq.workers.dev/api/events?pageSize=2' \
  | grep -i x-gatepass-cache      # miss the first time, hit after that, in that colo
```

The cache is per data centre, so a `miss` in a colo that has not seen the URL is expected; and client-side
`time_total` from a distant or mobile network is dominated by the network, not the cache — on this machine
a hit and a miss differ by too little to read from a stopwatch, which is exactly why the header exists.

**What this does not do yet:** nothing watches these lines. There is no alert on a 5xx spike or a crawl
failure, and no Logpush sink beyond Workers Logs — `decisions/phase-12-scale-tranche.md` lists both as
next steps rather than pretending the log is monitoring.

## 10. Demo data and the seed

### 10.1 Commands

```bash
npm run seed          # idempotent: upsert two users and nine events; deletes nothing
npm run seed:reset    # DESTRUCTIVE: delete every booking and event, then seed
```

`npm run seed:reset` is the only way to replace an accumulated catalogue, because
D31 refuses to delete an event that has ever been booked. It is destructive and
irreversible. Do not run it without an explicit instruction naming the target
database.

The seed reads `DATABASE_URL` from `apps/api/.env` or the environment; it never
prints the URL, and it redacts `postgresql://…` from driver errors.

### 10.2 Accounts

| Email | Role | Password |
| --- | --- | --- |
| `admin@gatepass.dev` | `ADMIN` | `SEED_ADMIN_PASSWORD` |
| `organizer@gatepass.dev` | `ORGANIZER` | `SEED_ORGANIZER_PASSWORD` |

Both variables must be at least eight characters. When unset, the seed falls
back to the demo password documented in `docs/HANDOFF.md` (`Gatepass#2027`),
which is why the deployed demo accounts work. These are demo credentials for a
public deployment, not production secrets.

### 10.3 `SEED_*` variables

| Variable | Default | Effect |
| --- | --- | --- |
| `SEED_ADMIN_PASSWORD` | `Gatepass#2027` | Password hashed for the admin account |
| `SEED_ORGANIZER_PASSWORD` | `Gatepass#2027` | Password hashed for the organizer account |
| `SEED_API_BASE` | `https://gatepass.goutamkumar-sharmq.workers.dev` | Base URL used by the optional live login check |
| `SEED_SKIP_LOGIN_CHECK` | unset | Set to `1` to skip the live login proof |

The live login check at the end of the seed is a proof, not a requirement: it
warns instead of failing, because a reviewer seeding an empty database has no
deployment yet and a second seed inside a minute is legitimately rate-limited.

### 10.4 The nine events

Prices are integer paise (the API's money unit) with rupees for reading.

| Code | Name | City | Seats | Price |
| --- | --- | --- | ---: | ---: |
| `GP-NEON-NIGHTS` | Neon Nights: Synthwave Live | Jaipur | 240 | 149900 paise (₹1,499) |
| `GP-FOUNDERS-TABLE` | Founders Table 2027 | Jaipur | 120, **0 available** | 499900 paise (₹4,999) |
| `GP-RAJASTHAN-DERBY` | Rajasthan Derby | Jaipur | 500 | 89900 paise (₹899) |
| `GP-RANGOLI-KATHAK` | Rangoli: A Kathak Evening | Jaipur | 180 | 74900 paise (₹749) |
| `GP-PINK-CITY-LIT` | Pink City Lit Fest | Jaipur | 300 | 249900 paise (₹2,499) |
| `GP-JAIPUR-FOOD-CARNIVAL` | Jaipur Food Carnival | Jaipur | 400 | 59900 paise (₹599) |
| `GP-MONSOON-SESSIONS` | Monsoon Sessions: Live at the Dome | Mumbai | 450 | 189900 paise (₹1,899) |
| `GP-GARDEN-CITY-DESIGN` | Garden City Design Week | Bengaluru | 220 | 349900 paise (₹3,499) |
| `GP-SIRI-FORT-SUMMER` | Siri Fort Summer Theatre | New Delhi | 300 | 84900 paise (₹849) |

`GP-FOUNDERS-TABLE` is deliberately sold out so the UI always has a disabled
state to render. Each start time is recomputed on every run as the next
occurrence of the event's month/day at its Asia/Kolkata wall clock, stored as
UTC, so the catalogue stays in the future across reruns.

### 10.5 Idempotency rules

- Users upsert on `email`; a rerun refreshes the password hash and repairs the
  role instead of duplicating the row.
- Events upsert on `code`; metadata (name, venue, city, category, start, price,
  currency, image, organizer, `updated_at`) is refreshed.
- `seats_total` and `seats_available` are **never** rewritten by the seed. A
  rerun must not resurrect seats customers have bought and must not reopen the
  sold-out fixture. `seed:reset` recreates the events, which is the only way the
  seed resets inventory.
- The seed prints the seeded rows, a counts check (`users=2 events=9`), and the
  database totals; it fails if either count is wrong.

Live catalogue while writing this document (read from
`GET /api/events?pageSize=48`): `meta.total = 9`, Jaipur 6 / Mumbai 1 /
Bengaluru 1 / New Delhi 1. Seats reflected earlier QA bookings:
`GP-NEON-NIGHTS 237/240`, `GP-RAJASTHAN-DERBY 499/500`, everything else at its
seeded count, and `GP-FOUNDERS-TABLE 0/120`. `npm run seed` will not restore the
three and one seats that were booked; only a reset recreates the catalogue.

## 11. Platform ceilings that shape operations

Copied from `AGENTS.md` because they determine what an operator should expect
when something fails.

| Ceiling | Consequence |
| --- | --- |
| `workerd` caps PBKDF2 at 100 000 iterations | 600 000 throws `NotSupportedError` only at runtime, never in Node. Do not "raise the iteration count" to OWASP's figure without a platform change. |
| Prisma unique violations arrive as SQLSTATE `23505`, not `P2002`; `instanceof` dies in bundling | Duplicate handling matches `error.code` structurally and accepts both. |
| Postgres `ON DELETE RESTRICT` raises SQLSTATE `23001` (restrict_violation), not `23503` | The event delete matches `23001`, `23503`, `P2003`, `P2014`; the 500 log prints `code` and `meta`. |
| Neon HTTP adapter has no interactive transactions | Every atomic write is one statement (the booking/cancel CTEs). A future write path cannot use `$transaction`. |
| Cloudflare Rate Limiting binding counts per location | It cannot be a global budget; enforcement is the Postgres counter. The binding is declared in `wrangler.jsonc` but not wired. |
| Batch-insert/query latency depends on colo placement | `placement.mode: "smart"` co-locates the Worker with Neon; `/api/health` reports `ms`, `steps`, `colo`. |
| Neon Free forbids changing `suspend_timeout_seconds` (HTTP 412) | The first query after idle pays a compute wake; it cannot be tuned away on the free plan. |
| Workers Free CPU is 10 ms | Workers Paid is required; PBKDF2 alone exceeds the free CPU budget. |
| Workers memory is 128 MB per isolate | No large in-process caches; keep the Prisma client bundled-small. |
| The Worker bundle was 1.59 MB gzip at the Phase 1 spike | The free-plan cap is 3 MB gzip; `compilerBuild = "small"` is the lever if it grows. The current deployed bundle was not re-measured in this session. |

## 12. First response to a problem

1. `curl -s .../api/health` — separates "database unreachable" from "code
   broken". `db: "unconfigured"` means the secret is missing; `db: "unreachable"`
   means the query failed.
2. `node scripts/db-probe.mjs` — if health says unreachable, this says whether
   DNS reaches Neon at all.
3. `XDG_CONFIG_HOME="$PWD/.wrangler-home" npx wrangler tail --format pretty` —
   the generic 500 log line names the structural code and metadata.
4. `npx prisma migrate status` — a schema/ledger drift after a hand-applied
   migration looks like a pending migration against a database that already has
   the tables.
5. `XDG_CONFIG_HOME="$PWD/.wrangler-home" npx wrangler versions list` — decide
   whether a rollback is warranted, and remember §7: code rolls back, the
   schema does not.

## 13. Known operational gaps

- Neon password rotation is deferred by the owner
  (`decisions/phase-6-bookings.md`). Worth raising: one early session's log
  contained a live Neon password, which is redacted in `prompts/` (§ the
  redaction table in `prompts/README.md`) — rotate it if the harness store was
  ever shared outside this machine.
- No CI workflow or integration suite is committed at `04ea870`, so the database
  side is exercised by the deploy and the Bruno collection rather than by a
  pipeline (see `docs/TESTING.md` §7).
