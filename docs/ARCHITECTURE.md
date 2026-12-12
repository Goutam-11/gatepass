# Architecture

How a request travels from the browser to a row in Postgres and back, and why the
boundaries are where they are. Every statement here is traceable to a file; where a
decision explains a choice it is cited by its `docs/PLAN.md` identifier (D1–D33).

Companion documents: [DATA-MODEL.md](DATA-MODEL.md) for the tables and constraints,
[API.md](API.md) for the wire contract, [TESTING.md](TESTING.md) for the suites and the
test seams, [OPERATIONS.md](OPERATIONS.md) for deploy, migrations and telemetry.

## 1. One screen

```
┌─ browser (same origin) ─────────────────────────────────────────────────────────────┐
│ apps/web/src/main.tsx → app.tsx (router) → routes/*Page                             │
│             │                                                                       │
│ features/* (TanStack Query hooks; the URL is the filter state)                      │
│             │                                                                       │
│ components/* (shell, dialogs, Pagination, fields)                                   │
│             │                                                                       │
│ api/gateway.ts → api/client.ts (fetch + ApiError)                                   │
│ styles.css @theme ← DESIGN.md is the contract                                       │
└─────────────────────────────────────────────────────────────────────────────────────┘
                         │ same-origin fetch /api/*
                         ▼
┌─ Cloudflare Worker (one deploy: SPA + API) ─────────────────────────────────────────┐
│ wrangler.jsonc: assets ./apps/web/dist, run_worker_first ["/api/*"]                 │
│                                                                                     │
│ apps/api/src/worker.ts   export default { fetch(request) }                          │
│   forwardVisitor: request.cf.city/region → cf-ipcity / cf-region headers            │
│   handleAsNodeRequest(8080, request, env, ctx)                                      │
│             │                                                                       │
│      node:http bridge → createServer(createApp(config))                             │
│                                                                                     │
│ apps/api/src/app.ts                                                                 │
│   express.json(256kb) → /api/health /api/geo /api/auth /api/events /api/bookings    │
│   → 404 → error mapper (DomainError → { error: { code, message, fields? } })        │
│   router → guard → service → repository → db/client.ts (PrismaNeonHttp)             │
└─────────────────────────────────────────────────────────────────────────────────────┘
                         │ HTTPS
                         ▼
         Neon Postgres (ap-southeast-1): users · events · bookings · rate_limit_windows
```

Two halves, one origin. Static Assets serves the built SPA; `run_worker_first` sends
`/api/*` to the Worker first, and any other unknown path falls back to `index.html` so
React Router can deep-link (`wrangler.jsonc`, D2). There is no CORS configuration because
there is no second origin.

## 2. One booking request, hop by hop

`POST /api/events/:id/book {"tickets":2}` from a signed-in customer.

| # | Hop | File | What happens |
| --- | --- | --- | --- |
| 1 | Click `Confirm booking` | `apps/web/src/features/event/BookingPanel.tsx` | Stepper value is capped at `min(10, seatsAvailable)`; a signed-out visitor is sent to `/login?returnTo=/events/<id>` before any request. |
| 2 | API call | `apps/web/src/api/gateway.ts` → `apps/web/src/api/client.ts` | `eventsApi.book` builds `/api/events/<id>/book`; `apiRequest` sets `Authorization: Bearer <token>` from `localStorage` (`auth/session.ts`, D7) and `Content-Type: application/json`. |
| 3 | Fetch | browser | Same-origin request; no CORS preflight. |
| 4 | Worker entry | `apps/api/src/worker.ts` | `fetch(request)` runs `forwardVisitor` (`geo/visitorHeaders.ts`), cloning the request only when there is a city/region to forward, then `handleAsNodeRequest(8080, …)`. |
| 5 | `node:http` bridge | `cloudflare:node` | Rebuilds the request as a Node-style request for the server listening on port 8080. |
| 6 | Express app | `apps/api/src/app.ts` | `createServer(createApp(config))` was built once at module load; `express.json({limit:"256kb"})` parses the body. |
| 7 | Router | `apps/api/src/bookings/routes.ts` | `router.post("/events/:id/book", …)` mounted at `/api`; the event router is mounted at `/api/events` but has no `:id/book` route, so the path falls through to this one. |
| 8 | Guard | `apps/api/src/auth/guard.ts` | `authenticate(secret)` verifies the HS256 token with `jose` (`lib/tokens.ts`), sets `req.user = {id, role, email}`; failure is `401 NOT_AUTHENTICATED`. |
| 9 | Rate limit | `apps/api/src/lib/rateLimit.ts` + `lib/postgresRateLimiter.ts` | Mounted after authentication and keyed by `currentUser(req).id`; 20 attempts per 60 s, charged per attempt (`bookings/routes.ts`). |
| 10 | Handler | `apps/api/src/bookings/routes.ts` | `service.book(currentActor(req), req.params.id, req.body)`; the handler is three lines. |
| 11 | Service | `apps/api/src/bookings/service.ts` | `assertBookRequest` validates the count (`bookings/validation.ts`), `uuidOr` refuses a malformed id with the same `409`, then calls the repository with `clock.now()`. |
| 12 | Repository | `apps/api/src/bookings/repository.ts` → `bookings/booking.sql.ts` | `bookSeats` issues one `$queryRaw` statement (§7). |
| 13 | Driver | `apps/api/src/db/client.ts` | `PrismaNeonHttp` sends the statement over HTTPS to Neon (stateless; no pool to open or close, D4). |
| 14 | Database | Postgres | The `UPDATE … RETURNING` and the `INSERT … SELECT` run as one statement (§7). |
| 15 | Response | `bookings/routes.ts` | One row → `201` with the booking; zero rows → `DomainError("EVENT_NOT_BOOKABLE", …, 409)` from the service. |
| 16 | Error mapper | `app.ts` | `isDomainError` → `res.status(error.status).json({error:{code,message,fields?}})`. |
| 17 | Client | `apps/web/src/api/client.ts` | Non-2xx becomes `ApiError(status, code, message, fields)`; the panel maps `EVENT_NOT_BOOKABLE` to its own sentence and keeps the form. |
| 18 | Cache | `apps/web/src/features/event/BookingPanel.tsx` | Success invalidates `["events"]`, `["bookings"]` and `["my-events"]` so every seat counter refetches. |

The route tests exercise hops 6–16 against a real in-process HTTP server and faked
repositories (`apps/api/tests/unit/bookingRoutes.test.ts`); see [TESTING.md](TESTING.md).

## 3. `createApp(config)`: the platform-free seam

`apps/api/src/app.ts` exports `createApp(config: AppConfig): Express`. It imports Express
and the application's own modules, and nothing platform-specific: no `cloudflare:*`, no
`node:fs` — the comment on the function says exactly this — and no `process.env`; the
config object carries the connection string and signing secret, and the adapter reads them
from wherever its platform keeps them.

`AppConfig` is both the production wiring and the test seam:

| Field | Production | Tests |
| --- | --- | --- |
| `databaseUrl` | Worker binding `DATABASE_URL` (`worker.ts`) or `process.env.DATABASE_URL` (`server.ts`) | `""`, which makes `prisma` `null` and forces injected repositories |
| `jwtSecret` | Worker binding `JWT_SECRET` | a literal secret; tokens are signed with it in the test |
| `users` | `createUserRepository(prisma)` | `FakeUserRepository` (`tests/support/fakeUsers.ts`) |
| `events` | `createEventRepository(prisma)` | `FakeEventRepository` (`tests/support/fakeEvents.ts`) |
| `bookings` | `createBookingRepository(prisma)` | `StubBookingRepository` (`tests/support/stubBookings.ts`) |
| `limiters` | `buildLimiters(counter)` — Postgres fixed windows | a stub whose `check(key)` records keys and can refuse |
| `bookingLimiters` | `buildBookingLimiters(counter)` | same shape, one `book` limiter |
| `clock` | `systemClock` (`lib/clock.ts`) | `fixedClock("…")` |

Two consequences fall out of the config:

- **Missing configuration degrades instead of crashing** (phase 1: "degrade, never
  crash"). With no `databaseUrl` the health route answers `503 {"ok":false,
  "db":"unconfigured"}` and the data routers are not mounted; with no `jwtSecret` the
  auth, event and booking routers are not mounted either, so those paths answer the
  catch-all `404 NOT_FOUND`. `/api/geo` never has a dependency and always answers.
- **Identity cannot come from the body.** Services receive an `Actor`
  (`lib/actor.ts`) built by `currentActor(req)` from verified claims, so a module that
  shares the type cannot accidentally accept a user id from JSON.

The tests use the seam directly: `createServer(createApp({databaseUrl:"", jwtSecret,
users, events, bookings, bookingLimiters, clock})).listen(0)` then `fetch` against the
bound port (`apps/api/tests/unit/bookingRoutes.test.ts`, `errorMapping.test.ts`). Service
tests skip HTTP entirely and call the service with fakes.

## 4. Adapters

D3 specifies a `createApp()` factory with thin adapters. Two exist in this tree:

| Adapter | File | Behaviour |
| --- | --- | --- |
| Cloudflare Worker (production) | `apps/api/src/worker.ts` | Reads `DATABASE_URL`/`JWT_SECRET` from `env`, builds the app once, `createServer(app)` and `server.listen(8080)` at module scope, and exports a `fetch` handler that forwards the visitor's `cf.city`/`cf.region` as `cf-ipcity`/`cf-region` before `handleAsNodeRequest(PORT, …)`. |
| Node (local / fallback) | `apps/api/src/server.ts` | `createApp` from `process.env`, `app.listen(process.env.PORT ?? 8787)`. Keeps D1 reversible. |

D3 and [HANDOFF.md](HANDOFF.md) name a third adapter, `vercel.ts`; `AGENTS.md` records
that it "was never written", and **no `apps/api/src/vercel.ts` exists in the
repository** — the Vercel adapter is a stated intent, not code. One description is still
looser than the code: D1 and `AGENTS.md` call the bridge `createServer` +
`httpServerHandler`, while `worker.ts` imports `handleAsNodeRequest` and exports its own
`fetch` — the change D33 records ("`worker.ts` now exports a `fetch` handler rather than
`httpServerHandler({ port })`"). That drift is reported, not fixed.

## 5. The Express pipeline

`createApp` builds one middleware chain, in this order:

| Order | Mount | Middleware | Notes |
| --- | --- | --- | --- |
| 1 | — | `app.disable("x-powered-by")`, `express.json({limit:"256kb"})` | Malformed or oversized bodies are body-parser errors, not domain errors. |
| 2 | `/api` | `healthRouter(prisma)` | `GET /api/health`; `503` when unconfigured or unreachable. |
| 3 | `/api` | `geoRouter()` | `GET /api/geo`; dependency-free by design (D33). |
| 4 | `/api/auth` | `registerAuthRouter` | Only when `users` and `jwtSecret` are present. |
| 5 | `/api/events` | `registerEventRouter` | Only when `events` and `jwtSecret` are present. |
| 6 | `/api` | `registerBookingRouter` | Only when `bookings` and `jwtSecret` are present; serves `/api/events/:id/book`, `/api/bookings/:id/cancel`, `/api/bookings/me`. |
| 7 | — | 404 handler | `{error:{code:"NOT_FOUND",message:"No such route."}}`. |
| 8 | — | error handler | `DomainError` → its own status/code; body-parser error → `VALIDATION` with a fixed message; anything else → `500 INTERNAL_ERROR` and a log line. |

The 500 branch never echoes `error.message`: a driver error can embed the connection
string, and `/api/health` and `/api/auth/*` are public (PLAN §2, "Error responses"). The
log line appends the driver's structural `code` and `meta` (`describeCode`) because the
code production raises has three times differed from the documented one (`AGENTS.md`,
platform ceilings).

## 6. Module split

Each feature module is a port, an adapter, a service and a boundary validator. The
route file is HTTP only; the service is rules; the repository is the only place that
knows Prisma or SQL.

| Module | Port (type) | Adapter | Service | Validation / domain rules |
| --- | --- | --- | --- | --- |
| `auth/` | `UserRepository` (`auth/types.ts`) | `auth/repository.ts` (Prisma; translates `23505`/`P2002` into `DuplicateEmailError`) | `auth/service.ts` (register, login, become-organizer) | `auth/credentials.ts` (email normalisation and format check, password length), `lib/password.ts` (PBKDF2), `lib/tokens.ts` (JWT) |
| `events/` | `EventRepository` (`events/types.ts`) | `events/repository.ts` (typed Prisma; `deleteMany` for the RESTRICT path) | `events/service.ts` (ownership, pagination, create/update/delete/add-seats) | `events/validation.ts`, `events/filter.ts` (one `where` builder), `events/city.ts` (D33 derivation), `lib/eventCode.ts`, `lib/pagination.ts` |
| `bookings/` | `BookingRepository` (`bookings/types.ts`) | `bookings/repository.ts` (Prisma reads) + `bookings/booking.sql.ts` (the two raw CTE writes) | `bookings/service.ts` | `bookings/validation.ts` (whole count, 1 ≤ tickets ≤ 10 via `lib/tickets.ts`'s `MAX_TICKETS_PER_BOOKING`) |
| `geo/` | none | none | none | `geo/routes.ts` (three headers, three nulls), `geo/visitorHeaders.ts` (pure Worker helper) |
| `lib/` | ports and pure rules | `postgresRateLimiter.ts`, `rateLimitCounter.ts`; `cloudflareRateLimiter.ts` is **not wired** | `rateLimit.ts` middleware | `errors.ts`, `tickets.ts`, `eventCode.ts`, `pagination.ts`, `uuid.ts`, `prismaErrors.ts`, `httpErrors.ts`, `clock.ts`, `actor.ts`, `password.ts`, `tokens.ts` |
| `db/` | — | `db/client.ts` (`PrismaNeonHttp`) | — | — |
| `routes/` | — | `routes/health.ts` | — | — |

Where validation lives, precisely:

- **Body shape** is validated in the module's `validation.ts` (or `auth/credentials.ts`
  for credentials) before the repository is touched. `assertEventCreate`,
  `assertEventUpdate`, `assertSeatIncrease`, `assertBookRequest`, `normalizeEmail`,
  `assertEmailFormat` (register only), `assertPasswordStrength`.
- **Query strings** are parsed by `lib/pagination.ts` (`page`, `pageSize`, defaults 12
  and 48, D28) and `events/validation.ts` (filters, including the from > to and min > max
  contradictions).
- **Path ids** are shape-checked by `lib/uuid.ts`. `uuidOr` in bookings maps a non-uuid
  to the same `409` the domain uses. Every event path — `events/service.ts get()` and
  the shared `requireMutableEvent` behind `PUT`, `DELETE` and `add-seats` — calls
  `assertEventId` first, which maps the same shape failure to the resource's
  `404 NOT_FOUND` before the store is read (D32, phase 10). There is no event route
  left that can send a malformed id to the driver.
- **Rules that need the row** are not pre-checked; they are predicates inside the
  statement that writes (`booking.sql.ts`, §7–§8), or, for the event delete, the foreign
  key itself (§9).

The error translation layer is `lib/prismaErrors.ts`: unique violations match SQLSTATE
`23505` or Prisma's `P2002`; refused deletes match `23001`, `23503`, `P2003`, `P2014`;
missing records match `P2025`. Matching is structural (`error.code`) because class
identity does not survive bundling into the Worker.

## 7. The booking write: one statement

`apps/api/src/bookings/booking.sql.ts`, `bookSeats` (quoted exactly as the template
literal's body; the `${…}` placeholders are Prisma tagged-template bind parameters):

```sql
    WITH picked AS (
      UPDATE events
         SET seats_available = seats_available - ${tickets}
       WHERE id = ${eventId}::uuid
         AND starts_at > ${now}
         AND seats_available >= ${tickets}
      RETURNING id, code, price_paise
    ), taken AS (
      INSERT INTO bookings (id, event_id, user_id, tickets, total_paise, status, booked_at)
      SELECT gen_random_uuid(), picked.id, ${userId}::uuid, ${tickets},
             picked.price_paise * ${tickets}, 'confirmed', ${now}
        FROM picked
      RETURNING id, event_id, user_id, tickets, total_paise, status, booked_at, cancelled_at
    )
    SELECT taken.id, taken.event_id, picked.code, taken.user_id, taken.tickets,
           taken.total_paise, taken.status, taken.booked_at, taken.cancelled_at
      FROM taken JOIN picked ON picked.id = taken.event_id
```

Clause by clause:

- **`WITH picked AS (UPDATE …)`** — a data-modifying CTE. The `UPDATE` decrements the
  counter and returns only the rows that matched.
- **`id = ${eventId}::uuid`** — an explicit cast so the bind parameter is `uuid`. The
  service has already refused a value that is not uuid-shaped (`uuidOr`), so the driver
  never sees a cast error.
- **`starts_at > ${now}`** — the event must still be upcoming. `now` is `clock.now()`,
  injected (`lib/clock.ts`), so the rule is testable and one request evaluates it once.
- **`seats_available >= ${tickets}`** — the oversell guard. It is part of the same
  `UPDATE` that takes the seats, so it is evaluated against the current committed row
  under that row's lock, not against a value read by an earlier `SELECT`.
- **`RETURNING id, code, price_paise`** — zero rows is the answer "not bookable"; one
  row feeds the insert.
- **`taken AS (INSERT … SELECT … FROM picked)`** — the insert can only produce a row if
  the update produced one. `gen_random_uuid()` generates the key in the database (Prisma's
  `@default(uuid())` is client-side, and this path bypasses the client).
- **`picked.price_paise * ${tickets}`** — the total is snapshotted at booking time. A
  later `PUT` that changes the price cannot rewrite what was paid (phase 6).
- **`'confirmed'`, `${now}`** — the initial status and booking instant, both part of the
  same row write.
- **the final `SELECT … FROM taken JOIN picked`** — returns the row plus the event `code`
  in one result, and makes the statement's value the booking, so the caller needs no
  second read.
- **`toBookingRecord`** normalises the driver's text timestamps into `Date` once, because
  Neon returns `TIMESTAMPTZ` as text through HTTP (phase 6, issue 4).

### Why there is no interactive transaction

`db/client.ts` states the constraint: Workers have no TCP sockets, so `PrismaNeonHttp`
is the only transport, and its `startTransaction()` rejects ("Transactions are not
supported in HTTP mode"). D4 chose the HTTP adapter because a WebSocket pool cannot
outlive a request in an isolate, and D13/PLAN §2 turn that into the rule: every atomic
write is one statement. A read-then-write pair (`SELECT seats; UPDATE seats;`) cannot be
made atomic here, which is why availability is never read before the write.

### What makes oversell impossible

Three independent layers, in the order they would have to fail:

1. **The predicate is inside the write.** Two concurrent bookings for the last seat
   serialise on the event row; the second re-evaluates `seats_available >= tickets`
   against the first booking's committed result and matches zero rows. It cannot use a
   stale value, because it never read one.
2. **Zero rows is a refusal, not a retry.** The service throws
   `409 EVENT_NOT_BOOKABLE` and no booking row exists, so seats and bookings cannot
   disagree.
3. **The database refuses the state anyway.** Migration `20261211124000_init` adds
   `events_seats_sane CHECK (seats_available >= 0 AND seats_available <= seats_total)`
   (PLAN §4.1), so a future code path that tried to write a negative or over-total
   counter would fail inside Postgres.

The per-request cap of 10 (`lib/tickets.ts`, `bookings/validation.ts`) and the
`bookings.tickets_sane CHECK (tickets >= 1)` bound the size of each step. The 409 does
not distinguish a missing event, a started event and a full one — one code, no oracle
(phase 6).

## 8. The cancel path

`bookings/booking.sql.ts`, `cancelBooking` (quoted exactly):

```sql
    WITH revoked AS (
      UPDATE bookings
         SET status = 'cancelled',
             cancelled_at = ${now}
       WHERE id = ${bookingId}::uuid
         AND user_id = ${userId}::uuid
         AND status = 'confirmed'
         AND EXISTS (
           SELECT 1 FROM events WHERE events.id = bookings.event_id AND events.starts_at > ${now}
         )
      RETURNING id, event_id, user_id, tickets, total_paise, status, booked_at, cancelled_at
    ), restored AS (
      UPDATE events
         SET seats_available = events.seats_available + revoked.tickets
        FROM revoked
       WHERE events.id = revoked.event_id
      RETURNING events.id
    )
    SELECT revoked.id, revoked.event_id, events.code, revoked.user_id, revoked.tickets,
           revoked.total_paise, revoked.status, revoked.booked_at, revoked.cancelled_at
      FROM revoked
      JOIN restored ON restored.id = revoked.event_id
      JOIN events ON events.id = revoked.event_id
```

Every rule is a predicate in the same statement:

| Predicate | Rule |
| --- | --- |
| `id = ${bookingId}::uuid` | the booking exists (a non-uuid is refused earlier by `uuidOr`) |
| `user_id = ${userId}::uuid` | the caller owns it — the booking's own ownership predicate, the customer-side counterpart of D11 |
| `status = 'confirmed'` | it is not already cancelled — a double cancel cannot double-credit seats |
| `EXISTS (… starts_at > ${now})` | the event has not started |

The second CTE restores `tickets` in the same statement, so there is no state in which a
booking is cancelled but its seats are not back. Zero rows produces one
`409 NOT_CANCELLABLE` for all four causes — already cancelled, started, someone else's,
unknown — deliberately not a `403`, because a distinct answer would confirm which booking
ids exist (PLAN §5.8, phase 6).

The cancelled row is not deleted: it stays as the customer's record, which is also why
an event with any booking cannot be deleted (§9).

## 9. Deleting an event: the RESTRICT rule

`DELETE /api/events/:id` (D31) is the one place where the guarantee is a foreign key, not
application code. The path:

1. `events/routes.ts` → `authenticate` → `service.remove(currentActor(req), id)`.
2. `events/service.ts` `requireMutableEvent` refuses a non-uuid `:id` with `404
   NOT_FOUND` before anything else, then loads the row: missing → `404 NOT_FOUND`,
   not the owner and not an ADMIN → `403 FORBIDDEN` (D11).
3. `events/repository.ts` `remove` issues `prisma.event.deleteMany({ where: { id } })`
   and catches a refusal through `isRefusedDelete` (`23001`, `23503`, `P2003`, `P2014`),
   returning `false`. There is **no booking pre-check**: the constraint is the check.
4. Back in the service, `false` plus a re-read distinguishes the two causes: the row is
   gone (a concurrent delete won) → `204` idempotently; the row still exists → `409
   EVENT_HAS_BOOKINGS`.

Migration `20261212091500_bookings_restrict` drops the original `ON DELETE CASCADE` and
re-adds `bookings_event_id_fkey … ON DELETE RESTRICT`. The reason is the race phase 6
found: `deleteMany({ where: { id, bookings: { none: {} } } })` evaluates `NOT EXISTS`
against the statement's snapshot, so a booking committed after the snapshot but before
the delete's row lock was invisible and the old cascade erased it. The constraint sees
every committed booking, including that one. Postgres raises SQLSTATE `23001`
(`restrict_violation`) for `ON DELETE RESTRICT` — not the documented `23503`, which is
what `NO ACTION` raises — which is why `isRefusedDelete` accepts four codes
(`AGENTS.md`, platform ceilings).

The consequence is permanent by design: an event that has ever been booked cannot be
deleted, cancelled bookings included. Replacing the demo catalogue requires the
destructive `npm run seed:reset` (D19), which is a separate script for that reason.

## 10. Growing inventory: add-seats

`POST /api/events/:id/add-seats {seats}` is the third and last statement that moves the
counter (PLAN §3.3). `events/validation.ts` bounds it to 1–10 000 per request
(`MAX_SEATS_PER_REQUEST`). `events/repository.ts` writes both counters in one typed
update:

```ts
seatsTotal: { increment: seats },
seatsAvailable: { increment: seats },
```

One `UPDATE` means `events_seats_sane` sees a single coherent row, so total and available
cannot disagree. `PUT /api/events/:id` refuses `seatsTotal` outright (`400`, "use POST
/api/events/:id/add-seats"), so inventory has one door. The repository is typed rather
than a second raw SQL file: one statement still satisfies D13, and the typed client keeps
row and date mapping (PLAN §3.3).

## 11. The city column (D33)

`events.city` is data, not decoration. On create, `assertEventCreate` uses a
caller-supplied city (trimmed, ≤ 80) or derives one from the venue's last comma-separated
segment (`events/city.ts` `deriveCity`: `Jawahar Kala Kendra, Jaipur` → `Jaipur`). On
`PUT`, a supplied city wins; otherwise moving the venue re-derives it; a patch that
touches neither leaves the column alone. Migration `20261212171612_add_event_city` adds
the column nullable, backfills it with the same rule in SQL
(`split_part(venue, ',', -1)` with a fallback to the venue and `left(…, 80)`), sets
`NOT NULL`, and creates `events_city_starts_at_idx`.

`GET /api/events` and `/api/events/search` accept `?city=` as a case-insensitive **exact**
match (`events/filter.ts`: `{ equals, mode: "insensitive" }`) that composes with every
other filter; an empty value means "no filter". The reason it is server-side is stated in
D33: a client-side city list would advertise cities the API cannot serve. The seed states
`Jaipur`/`Mumbai`/`Bengaluru`/`New Delhi` explicitly because the heuristic cannot tell a
suburb from a city (`Jaipur Convention Centre, Sitapura` would derive `Sitapura`).

## 12. Placement and health telemetry

The Worker is database-bound: every request pays a round trip to Neon in
`ap-southeast-1`. `wrangler.jsonc` therefore sets `"placement": {"mode": "smart"}` so the
Worker runs near the database rather than near the visitor; the file records 42 ms/query
with placement against 700–1331 ms from a distant colo, and PLAN §2 records the same
effect as a 30–120 ms warm path against 569–2324 ms elsewhere. The
native rate-limit bindings are declared in `wrangler.jsonc` but **not wired**:
`lib/cloudflareRateLimiter.ts` is marked "NOT WIRED" because its counters are per
location and never combine (D29); enforcement lives in Postgres.

`GET /api/health` (`routes/health.ts`) is the telemetry that makes placement visible:

| Field | Source | Meaning |
| --- | --- | --- |
| `ok` | constant `true` on success | the probe succeeded |
| `db` | `"ok"` / `"unreachable"` / `"unconfigured"` | three explicit states instead of a crash (phase 1) |
| `ms` | `Date.now()` around the probe | total wall time |
| `queries` | `?queries=n` clamped to 1–5 | how many `SELECT 1` probes ran |
| `steps` | per-probe durations | separates first-query cost (connection, compute wake, compiler init) from warm cost |
| `colo` | `req.cloudflare?.cf?.colo` | the Cloudflare location that served the request; omitted when absent |

A failed probe answers `503 {"ok":false,"db":"unreachable","steps":[…]}`. Because Neon
Free cannot change `suspend_timeout_seconds` (`HTTP 412`), the first query after idle
still pays a compute wake; the `steps` array is what shows it. `/api/health` runs a real
database query, so it is a readiness probe, not a liveness one — see
[OPERATIONS.md](OPERATIONS.md).

## 13. The web application

One directory, six layers, each with one job. Imports point downward — routes → features →
components → api/lib, with `styles.css` as the token layer — and production code never
imports upward into `routes/` (only a page's test renders the route entry point).

| Layer | Files | Rule |
| --- | --- | --- |
| Entry | `apps/web/src/main.tsx` | Renders `<App/>` in `StrictMode`, imports `styles.css` once. |
| Router + providers | `apps/web/src/app.tsx` | `QueryClientProvider` → `AuthProvider` → `BrowserRouter` → `Routes`. Route table: `/`, `/events/:id` public; `/bookings`, `/organizer` behind `RequireAuth`; `/login`, `/register` in `AuthLayout`; `*` is `NotFoundPage`. |
| Route entry points | `apps/web/src/routes/*.tsx` | Thin. One page re-exports its slice (`routes/BookingsPage.tsx` → `features/bookings/BookingsPage`); the others compose feature components (`DashboardPage`, `EventPage`, `OrganizerPage`) or hold one form (`LoginPage`, `RegisterPage`). |
| API | `apps/web/src/api/{client,gateway,bookings,types}.ts` | `client.ts` owns the API `fetch`: bearer header from `auth/session.ts`, JSON errors parsed into `ApiError(status, code, message, fields)`, one 401 handler (`setUnauthorizedHandler`) for `NOT_AUTHENTICATED` only. `gateway.ts` groups `authApi`/`eventsApi`; `bookings.ts` the booking calls. `types.ts` is the wire contract, carried locally because `packages/shared` was not built (phase 7, issue 8). The one other `fetch` is `lib/useGeo.ts`, which reads `/api/geo` directly because any failure there means "no detected city", not an error state. |
| State | TanStack Query 5 | `staleTime: 30_000`; retry only while `failureCount < 2` and only for non-`ApiError` or `>= 500` (a 4xx is an answer). Keys: `["events", filters]`, `["event", id]`, `["bookings", page, pageSize]`, `["my-events"]`. Every write invalidates the lists it can change; the dashboard uses `keepPreviousData` so a filter change dims the old page instead of collapsing to skeletons. |
| Features | `apps/web/src/features/{dashboard,event,bookings,organizer}/**` | One product slice each: its queries, hooks, local state and presentation (`EventCard`, `BookingPanel`, `CalendarMonth`, `OrganizerConsole`, `EditEventDialog`, …). |
| Components | `apps/web/src/components/**` | Shared shell and controls: `AppLayout`, `AuthLayout`, `RequireAuth`, `MobileMenu`, `SessionMenu`, `StatusChip`, `Pagination`, `DialogShell`, `SelectField`, `DateField`, `DateTimeField`, `MonthCalendar`, icons. |
| Tokens | `apps/web/src/styles.css` (`@theme`) | The only implementation of [DESIGN.md](../DESIGN.md) (D22). Tailwind 4 is CSS-first: `@theme` declares the palette, type scale, radii, shadows and motion, which generates the utilities (`bg-canvas`, `text-ink`, `rounded-card`, `shadow-lift`); `@layer components` holds the named classes (`topbar`, `ticket`, `perf`, `book-panel`, `ev-table`, `cal-chip`, …). No component invents a colour, radius or duration. |

Auth in the client: `auth/AuthContext.tsx` holds `{token, user}` and mirrors it to
`localStorage` under `gatepass.session.v1` (D7); `session.ts` validates the stored shape
on read; `becomeOrganizer` replaces the stored token because the role claim changed
(D10). `AppLayout` registers the single 401 reaction: clear the session and navigate to
`/login?returnTo=<path+query>` (replace, so Back does not loop).

Filters and pagination are URL state (D21/D28): `features/dashboard/filters.ts` reads and
writes `?q=&venue=&city=&category=&from=&to=&minPrice=&maxPrice=&page=&pageSize=`,
omitting defaults; `useDashboardFilters` debounces text at 400 ms and never writes the
detected city into a shared link. That is what makes a view shareable and a reload
identical.

Development keeps the same shapes as production: Vite serves the SPA on `:5173` and
proxies `/api` to the local Worker on `:8788` (`apps/web/vite.config.ts`), so every fetch
in the code is a same-origin path and no environment variable switches base URLs.

## 14. UI state conventions

The screens share one vocabulary, so a reviewer sees the same behaviour everywhere:

| State | Convention | Example |
| --- | --- | --- |
| Loading | A skeleton shaped like the answer, never a spinner | six card skeletons on the dashboard, two-column skeleton on the event page, three rows in the console |
| Empty | The copy plus one action | `No events match those filters.` + `Clear filters` |
| Error | Fixed copy chosen by the screen plus `Retry`; a 500's text is never shown | `We couldn't load events.` / `Something went wrong. Try again.` |
| 404 | An answer, so no retry | event page renders its not-found card |
| Signed out on a gated action | Redirect to `/login?returnTo=…` before the request | `RequireAuth` for pages; the booking panel for the action |
| Refused booking | `409 EVENT_NOT_BOOKABLE` in its own sentence, form kept | `Only N seats left — adjust your tickets.` |
| Refused cancel | `409 NOT_CANCELLABLE` in its own sentence, row kept | `This booking can no longer be cancelled.` |
| Forbidden write | `403` mapped to the console's own copy | `You don't manage this event.` |
| In-flight write | The dialog owns its request: Escape, Close and backdrop inert until it settles | phase 8, issue 1 |

Failure copy is owned by the screen, not by the API. Most screens branch on `ApiError.code`
and write their own sentence (`BookingPanel.describeBookingFailure`,
`features/bookings/useCancelBooking.ts`, `features/organizer/actionFailures.ts`), because a
`500` body could name internals. The login and register forms are the deliberate exception:
they render an `ApiError`'s message, since every 4xx there is a validated sentence
(`INVALID_CREDENTIALS`, `EMAIL_TAKEN`, `VALIDATION`) and a `500` still arrives as the fixed
`Something went wrong. Try again.` `role="status"` announces successes and `role="alert"`
announces errors, as DESIGN.md commits.

## 15. Related documents

- [DATA-MODEL.md](DATA-MODEL.md) — every table, column, index and constraint, the
  ownership rule, and the delete behaviour per relation.
- [API.md](API.md) — endpoints, request/response JSON, the error-code table, rate limits
  and the `/api/geo` header contract.
- [TESTING.md](TESTING.md) — the suites, the fakes, the test seams and the evidence for
  the concurrency and double-cancel claims.
- [OPERATIONS.md](OPERATIONS.md) — deploy, secrets, migrations, rollback, logs, seed data
  and `/api/health`.
