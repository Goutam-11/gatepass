# Testing

How Gatepass is tested, what each layer proves, and where the load-bearing
claims are pinned. The numbers from the current run are in
[`TEST-REPORT.md`](TEST-REPORT.md); this file explains how to reproduce them and
why the suites are shaped the way they are.

## 1. Commands

Run from the repository root. `$HOME` is read-only on this machine, so npm must
use the repository cache configured in `.npmrc`; if a command is invoked through
`npx` it resolves the pinned local binaries rather than downloading.

| What | Command | Result |
| --- | --- | --- |
| API suite | `cd apps/api && npx vitest run` | 31 files, 427 tests |
| API watch mode | `cd apps/api && npx vitest` | same files, reruns on change |
| API type check | `npx tsc -p apps/api/tsconfig.json --noEmit` | clean |
| Web suite | `npm test -w @gatepass/web` | 35 files, 312 tests |
| Web watch mode | `npm run test:watch -w @gatepass/web` | same files, reruns on change |
| Web type check | `npx tsc -p apps/web/tsconfig.json --noEmit` | clean |
| Web production build | `npm run build -w @gatepass/web` | type-checks, then Vite build |
| Both suites | `npm test` | runs each workspace's `test` script |
| Both type checks | `npm run typecheck` | runs each workspace's `typecheck` script |

One file, one test:

```bash
cd apps/api && npx vitest run tests/unit/bookingRepository.test.ts
cd apps/api && npx vitest run tests/unit/bookingRepository.test.ts -t "guards the decrement"
npm test -w @gatepass/web -- src/features/dashboard/DashboardPage.test.tsx
```

Configuration:

- `apps/api/vitest.config.ts` includes `tests/**/*.test.ts`, `environment: "node"`,
  and `fileParallelism: false`. Serial files are deliberate: the suites share
  process-wide module state and are cheap enough (11.28 s for 31 files) that
  parallel workers buy little.
- `apps/web/vite.config.ts` adds a `test` block: `environment: "jsdom"`,
  `setupFiles: ["./tests/setup.ts"]`, `css: false`,
  `include: ["src/**/*.test.{ts,tsx}", "tests/**/*.test.{ts,tsx}"]`,
  `restoreMocks: true`.
- `apps/web/tests/setup.ts` registers `@testing-library/jest-dom/vitest` and
  clears `localStorage` after each test, because the auth token lives there.

## 2. The layers and what each proves

There are four kinds of test in this repository, plus the intentionally absent
integration layer.

### 2.1 Pure unit tests (no HTTP, no Express)

Examples: `tests/unit/eventCode.test.ts`, `tests/unit/city.test.ts`,
`tests/unit/bookingValidation.test.ts`, `tests/unit/eventFilter.test.ts`,
`tests/unit/postgresRateLimiter.test.ts`, `tests/unit/tokens.test.ts`,
`tests/unit/password.test.ts`, `tests/unit/requestLog.test.ts`,
`tests/unit/httpCache.test.ts`.

They prove one rule per test against plain values or a small seam (an injected
clock, a fake counter, a captured log sink, a fake cache). They are fast and
precise, and they are where boundary conditions live: the 4-to-32-character event
code, the 80-character city clamp, the ten-ticket cap, expiry and tampering, the
fixed-window boundary, the 8-to-255-character idempotency key, the 500 ms slow-read
cut-off, and every transformation in the cache key. The ten-ticket cap is pinned in
`bookingValidation.test.ts` (the refusal) and `bookingRoutes.test.ts` (the
`400 TICKET_LIMIT` over HTTP); the uncalled `assertValidTicketCount` and its 23
specs were deleted in `dc9bf6e`, so there is no longer a second, unreachable copy of
that rule to test.

### 2.2 Service tests against faked repositories

Examples: `tests/unit/eventService.test.ts` (64 tests),
`tests/unit/bookingService.test.ts` (22), `tests/unit/registration.test.ts` (23),
`tests/unit/login.test.ts` (3), `tests/unit/becomeOrganizer.test.ts` (4).

They prove the application rules with the persistence boundary replaced:
ownership and IDOR, validation ordering, the `409` decisions, code
normalisation, city re-derivation, pagination clamps, the one-wait page read
(total and page asked for together, a second read only past the end), and the
booking replay — a key that already made a booking returns that row without
running the statement again. The fakes are not mocks of individual calls; they
are small in-memory implementations of the repository interfaces, so a test
exercises the real service code and the real branching.

### 2.3 HTTP route tests against fakes

Examples: `tests/unit/authRoutes.test.ts`, `eventRoutes.test.ts`,
`bookingRoutes.test.ts`, `geoRoutes.test.ts`, `errorMapping.test.ts`,
`rateLimitRoutes.test.ts`.

Each file boots a real `node:http` server on an ephemeral port with
`createServer(createApp({...}))`, then talks to it with `fetch`:

```ts
server = createServer(
  createApp({
    databaseUrl: "",
    jwtSecret: SECRET,
    users: new FakeUserRepository(),
    events: new FakeEventRepository(),
    bookings,
    bookingLimiters: { book: bookLimiter },
    clock: NOW,
  }),
).listen(0);
```

That means these are full-stack HTTP tests minus Postgres: Express 5, the JSON
body parser, the auth guard, the rate-limit middleware, the validators, the
services, the error mapper, and the 404 fallback all run for real. They pin the
wire contract — status codes, the `{ error: { code, message, fields? } }`
envelope, headers — which is what the SPA and the Bruno collection consume. The
new headers are pinned here: the three public reads answer
`public, s-maxage=30, stale-while-revalidate=60`, the organizer console and every
write answer `private, no-store` (a refused write included), and idempotency is
proven at the wire — the replay's `201` and `Idempotent-Replay: true`, the empty
booking budget, and the losing side of the unique-index race answering `201`
rather than `500`.

### 2.4 Web component and route tests (jsdom)

Examples: `src/features/dashboard/DashboardPage.test.tsx` (25 tests),
`src/features/organizer/OrganizerPage.test.tsx` (62),
`src/features/bookings/BookingsPage.test.tsx` (33),
`src/features/event/BookingPanel.test.tsx` (23),
`src/routes/EventPage.test.tsx` (11), and the `components/` files.

They render the real components with React Testing Library and user-event, and
mock only the API gateway (`src/api/gateway.ts`) or `fetch`. They prove what the
user sees and can do: URL-synced filters, the booking stepper's bounds, the
paise totals, the loading/empty/error branches, the `403`/`404`/`409` copy, focus
traps, Escape/backdrop dismissal, and the disabled reasons on sold-out or started
events. `restoreMocks: true` and a fresh `QueryClient` per render stop one test
inheriting another's state.

### 2.5 Integration tests (not present at this commit)

The policy is documented in `docs/PLAN.md` D6 and
`decisions/phase-3-schema-and-migration.md`: a thin integration suite runs in CI
against the dedicated Neon `test` branch (`br-restless-feather-bijfnvzm`), which
is deliberately left empty so CI exercises `prisma migrate deploy` for real, and
each file truncates `Booking`, `Event`, `User` in `beforeEach` and runs serially.
The parallel-booking race is the first spec that belongs there
(`docs/PLAN.md`§2 risks table).

The repository at `6b62370` does not contain that suite yet.
`apps/api/tests/` holds only `support/` and `unit/`; there is no
`tests/integration` directory. `.github/workflows/ci.yml` exists, but it runs only
the hermetic local layers — both suites, both type checks, the build and the docs
link check — and opens no database socket. The statements above describe the
intended CI layer, not something this checkout runs. The consequence is spelled
out in §7.

## 3. Why integration tests are CI-only

Three environment facts, all recorded during earlier phases, make a local
database suite unreliable here:

1. **DNS for `*.aws.neon.tech` comes and goes on this machine.** It has been
   fixed with `resolvectl dns wlp2s0 1.1.1.1 8.8.8.8` and broken again; a
   `migrate` run that answers `P1001` or `fetch failed` is usually the resolver,
   not the database. CI's resolver is stable.
2. **There is no local Postgres.** Docker and `psql` are not installed, and Neon
   Free is the only database. A test suite that needs a live branch would make
   the suite's result depend on this machine's network.
3. **The `test` branch must stay empty until CI migrates it.** If a developer
   migrated it by hand to run a test locally, CI would no longer be exercising
   `migrate deploy` on a clean branch, which is the point of the branch. The
   Phase 3 hand-applied-migration episode is exactly the failure mode the policy
   avoids.

The suite is consequently structured so that everything that can be proven
without a database is local, and everything that needs real concurrency,
constraints or the migration ledger is deferred to CI. Unit files stay local and
fast (11.28 s for the API suite), and a reviewer needs no credentials to run them.

## 4. The fakes and the `createApp(config)` seams

### 4.1 The fake repositories

| File | Double | Models | Deliberately does not model |
| --- | --- | --- | --- |
| `apps/api/tests/support/fakeUsers.ts` | `FakeUserRepository` | In-memory users, the unique email index (`DuplicateEmailError`), find-by-email/id, role update. | Password hashing, timestamps, database errors. |
| `apps/api/tests/support/fakeEvents.ts` | `FakeEventRepository` | The unique event-code index (`DuplicateEventCodeError`), search predicates (q over name/venue, venue contains, exact city, category, inclusive date/price bounds), upcoming filter, organizer scope, ordering, page slicing, `pageWithOrganizer`'s address join, counters (`createCalls`, `updateCalls`, `addSeatsCalls`, `findByIdCalls`) and a `blockedByBookings` lever. It mints uuid-shaped ids so a test cannot pass on an id the real `uuid` column would refuse. | SQL semantics, transactions, the `ON DELETE RESTRICT` constraint, timestamp precision. |
| `apps/api/tests/support/stubBookings.ts` | `StubBookingRepository` | Records every `book`/`cancel`/`pageByUser` call and returns canned rows. The booking rules live in SQL, so this is a stub, not a fake: it drives outcomes (a row, no row, a thrown error) rather than reimplementing the predicate. Its replay levers are `replayResult` (the row the key already made), `replayMisses` (make the pre-charge lookup lose a race) and `bookError` (the unique violation the driver raises). | The CTE itself; that is covered by the SQL text and parameter assertions in `bookingRepository.test.ts`. |

Additional doubles live inside the test files that need them, and are
intentionally not shared:

- `bookingRoutes.test.ts` defines `bookLimiter`, an object with `allowed`, `keys`
  and `check(key)`, so the test can prove the budget key is the user id and can
  force the `429` branch without making twenty requests.
- `eventRoutes.test.ts` defines `FakeHttpCache`, a `match`/`put` double with
  `matchCalls` and `putCalls`, because node has no `caches` global. It is what lets
  the route spec prove a hit does not reach the repository.
- `rateLimitRoutes.test.ts` and `rateLimitMiddleware.test.ts` use the real
  `createMemoryRateLimiter` as the limiter behind the route/middleware, so the
  HTTP behaviour is tested against a working counter.
- `postgresRateLimiter.test.ts` defines `fakeCounter()` which records buckets and
  window starts, plus a rejecting counter for the fail-open case.
- `eventRepository.test.ts` and `userRepository.test.ts` use a minimal
  `PrismaHandle`-shaped object whose `$queryRaw`/model methods return crafted
  rows or throw crafted errors (including `code: "23505"`).

The fakes reproduce exactly the behaviours the services depend on, and nothing
more. That is why `eventRepository.test.ts` exists: Prisma mapping and driver
error translation cannot be proven by a fake.

### 4.2 The `createApp` seams

`apps/api/src/app.ts` exports `createApp(config: AppConfig): Express` with no
platform imports. The config fields are the test seams:

| Field | Production | In tests | Effect |
| --- | --- | --- | --- |
| `databaseUrl` | Worker secret (pooled Neon URL) | `""` | Empty means "no Prisma". The client is `null`; health reports `db: "unconfigured"`, and routers are only mounted if their repositories/limiters are supplied. |
| `jwtSecret` | Worker secret | a test constant | Auth, event and booking routers are mounted only when it is non-empty. |
| `users` | Prisma-backed `createUserRepository` | `FakeUserRepository` | Replaces user persistence. |
| `events` | Prisma-backed `createEventRepository` | `FakeEventRepository` | Replaces event persistence. |
| `bookings` | Prisma-backed `createBookingRepository` | `StubBookingRepository` | Replaces booking persistence. |
| `limiters` | Postgres-backed register/login limiters | memory limiters or stub | Replaces the auth budgets. |
| `bookingLimiters` | Postgres-backed `book` limiter | `bookLimiter` stub | Replaces the booking budget. |
| `clock` | `systemClock` | `fixedClock("2026-12-12T09:00:00.000Z")` | Makes "upcoming" and `booked_at` deterministic. |

Two consequences worth stating:

- A test that passes only `databaseUrl: ""` and `jwtSecret` gets the health and
  geo routers plus a 404 for everything else — useful for `geoRoutes.test.ts` and
  for proving a route is not mounted without a database.
- The production path constructs Prisma from `databaseUrl` and builds the
  Postgres window counter, so the same `createApp` powers the Worker, the Node
  adapter and the route tests. The seams are optional overrides, not a separate
  test application.
- The event router carries one seam `createApp` does not expose:
  `registerEventRouter({ cache })`. In production the router resolves
  `caches.default` once at mount; under node it resolves `null` and every read
  runs uncached, which is what lets the suite run without a Cache API. The route
  spec mounts the router directly with a fake to prove the hit.

## 5. Evidence for the hard claims

Each claim below names the file and the `it()` block that pins it. Quoted names
are exact test names from the run in `TEST-REPORT.md`.

### 5.1 Concurrent booking / no oversell

There is no local test that fires parallel HTTP requests. The claim rests on
three layers, and this file is explicit about the difference:

1. **Statement shape and predicates** —
   `apps/api/tests/unit/bookingRepository.test.ts`:
   - `decrements and inserts in a single statement, with no transaction`:
     `expect(calls).toHaveLength(1)`. The fake Prisma's `$transaction` throws, so
     a reach for an interactive transaction fails the test.
   - `guards the decrement with the bookable event and the available seats`: the
     SQL text must match `UPDATE events`, `seats_available = seats_available -`,
     `seats_available >=`, `starts_at >`, `INSERT INTO bookings` and
     `price_paise *`; the bound params must be the event id, user id, ticket
     count and clock.
   The statement is quoted in full in `docs/ARCHITECTURE.md` and in
   `apps/api/src/bookings/booking.sql.ts`; the comment there explains that an
   empty result is the answer "not bookable", not an error.
2. **Database constraint** — `events_seats_sane` in
   `apps/api/prisma/migrations/20261211124000_init/migration.sql`:
   `CHECK (seats_available >= 0 AND seats_available <= seats_total)`. Phase 3
   verified a manual oversell is rejected with SQLSTATE `23514` (recorded in
   `decisions/phase-3-schema-and-migration.md`). The transaction's atomicity is
   Postgres's, not the test's.
3. **Live observation** — `decisions/phase-6-bookings.md` records eight parallel
   bookings against a one-seat event (exactly one `201`, seven `409`,
   `seatsAvailable = 0`, one row) and an independent verifier's 24 concurrent
   books against a two-seat event (exactly two granted). Also recorded there: a
   booking/delete harness at the same event, six times, with zero lost bookings
   in either ordering.

The integration spec that would automate layer 3 is listed as remaining work in
`docs/PLAN.md` and `docs/HANDOFF.md`; it is not in this checkout.

### 5.2 Double cancel

The cancel CTE updates only a `confirmed` booking owned by the caller whose event
has not started, and restores seats in the same statement. The second call sees
`status = 'cancelled'` and matches nothing.

- `apps/api/tests/unit/bookingRepository.test.ts`:
  `answers null when nothing matched — already cancelled, started, or not yours`
  proves the null result for every "not cancellable" cause at the statement
  boundary.
- `apps/api/tests/unit/bookingService.test.ts`:
  `answers 409 NOT_CANCELLABLE when the statement matched nothing` proves the
  service maps null to the single refusal.
- `apps/api/tests/unit/bookingRoutes.test.ts`:
  `answers 409 NOT_CANCELLABLE when nothing matched` proves the wire status and
  code.
- Live: `decisions/phase-6-bookings.md` records `200` then `409`, with the seat
  restored exactly once.

The deliberate product decision is that unknown, someone else's, already
cancelled and started all answer the same `409`, not `403`, so the API does not
confirm which bookings exist (`decisions/phase-6-bookings.md`).

### 5.3 Rate limits (5 / 10 / 20, fail-open)

| Budget | Enforcement | Test |
| --- | --- | --- |
| Register 5 per 60 s per IP | `createPostgresRateLimiter` with `scope: "register"`, `REGISTER_LIMIT = 5` | `rateLimitRoutes.test.ts` — `allows five registrations from one IP and rejects the sixth` (`[201 × 5, 429]`, `RATE_LIMITED`, positive `Retry-After`); `keeps a separate registration budget for another IP` (`[429, 201]`) |
| Login 10 per 60 s per IP | same adapter, `scope: "login"`, `LOGIN_LIMIT = 10` | `rateLimitRoutes.test.ts` — `allows ten login attempts from one IP and rejects the eleventh` (`[401 × 10, 429]`) |
| Book 20 per 60 s per user | same adapter, `scope: "book"`, `BOOK_LIMIT = 20`, mounted after authentication and keyed by `req.user.id`, with the replay lookup ahead of it | `bookingRoutes.test.ts` — `spends the caller's own budget, not the address's` (`bookLimiter.keys === ["user-1"]`); `answers 429 RATE_LIMITED with Retry-After when the budget is spent` (`429`, `retry-after: 60`, no repository call); `charges an attempt even when the ticket count is invalid`; and the control `returns the booking the key already made, without booking or spending budget` (a replay spends none) |

The literal 20 is the `BOOK_LIMIT` constant in `apps/api/src/app.ts`; no local
test makes twenty booking calls, and the 20-then-21st sequence is a recorded live
verifier result in `decisions/phase-6-bookings.md`. The route tests pin the
behaviour around the limit (per-user key, refusal mapping, per-attempt charge),
which is the part a wrong implementation would break.

Fail-open is pinned twice, at both boundaries:

- `postgresRateLimiter.test.ts` — `fails open when the counter is unavailable`:
  a rejecting counter still returns `true`.
- `rateLimitMiddleware.test.ts` — `fails open when the limiter throws`: a throwing
  limiter calls `next()`.

`postgresRateLimiter.test.ts` also covers the counting semantics:
`allows exactly the configured number of requests`, `gives each client its own
budget`, `scopes buckets so one limiter cannot spend another's budget`, and
`uses the same window inside a minute and a new one after it`. The atomic
increment itself is one SQL statement in
`apps/api/src/lib/rateLimitCounter.ts`
(`INSERT ... ON CONFLICT ... DO UPDATE ... RETURNING hits`); the adapter's tests
use a `WindowCounter` double, and the statement is exercised live rather than
against Postgres locally.

### 5.4 Ownership / IDOR

Two levels, both in the local suite:

- `apps/api/tests/unit/eventService.test.ts`, describe
  `event ownership (IDOR)`:
  - `refuses organizer B on organizer A's event with 403 and writes nothing`
  - `checks ownership before it validates the body, so a stranger learns nothing`
  - `lets a platform ADMIN mutate an event they do not own`
  - `answers 404 rather than 403 when the event does not exist`
- `apps/api/tests/unit/eventRoutes.test.ts`, describe
  `IDOR — organizer B against organizer A's event`:
  - `gets 403 on update, add-seats and delete, and changes nothing` — asserts
    `[403, 403, 403]`, three `FORBIDDEN` codes, the event row byte-identical, and
    `updateCalls === 0` / `addSeatsCalls === 0`.
  - `is still refused when organizer B's request body is invalid` — ownership
    before validation.
  - `is allowed when the platform ADMIN acts on the same event`.
  The same file has a `every protected route` sweep proving `401` without a
  token and `403` for a `USER` on every write route, plus `answers 401 for a
  token with a bad signature`.

The HTTP tests use a perfectly valid `ORGANIZER` token for organizer B, so a
passing IDOR test cannot be explained by a malformed token.

### 5.5 Validation and error mapping

- `errorMapping.test.ts` — `returns a generic 500 without leaking driver
  detail`: the thrown error embeds a fake `postgresql://…` string and the
  response body must not contain it. Also `answers 400 VALIDATION for malformed
  JSON instead of 500`, `answers 413 when the body is over the cap`, and
  `answers 500 INTERNAL_ERROR instead of blaming the request body`.
- `eventValidation.test.ts` — `refuses a paise or seat count that would overflow
  Postgres int4`, `refuses a price whose ten-ticket total would overflow the
  booking column`, `accepts an https imageUrl and rejects anything else`.
- `bookingValidation.test.ts` — `rejects more than ten tickets per request as
  TICKET_LIMIT`, `clamps the page size to 48 and never asks for a page below
  one`.
- `eventRoutes.test.ts` — `answers 400, not 500, for a filter bound Postgres
  cannot store`, `answers 400 for an unparseable filter`.
- Malformed ids — `eventRoutes.test.ts` has `answers 404 for a malformed id
  without reaching the store` once in each of the `GET`, `PUT`, `DELETE` and
  `add-seats` describes, asserting the shared 404 body and `findByIdCalls === 0`;
  `eventService.test.ts` pins the same before the store in `updateEvent`,
  `deleteEvent` and `addSeats` (`answers 404 for a malformed id without asking
  the store`). The bookings routes are the deliberate exception and keep one
  refusal each: `bookingService.test.ts` — `answers the same 409 for an id that
  cannot be an event, without reading anything` and `answers the same 409 for an
  id that cannot be a booking`.
- Email format — `authRoutes.test.ts` — `answers 400 VALIDATION with a field
  error for a malformed email`, and the control `still answers 401
  INVALID_CREDENTIALS for a malformed email`; `registration.test.ts` —
  `refuses the malformed email "not-an-email" without creating an account` (six
  shapes) and `still accepts an address with a plus tag and a multi-label
  domain`.

### 5.6 UI states

The SPA's state coverage is spread across the feature tests rather than a single
"states" file:

- Loading: `DashboardPage.test.tsx` — `shows exactly six skeleton cards while
  loading and no spinner`; `BookingsPage.test.tsx` — `shows a calendar-shaped
  skeleton while loading, and row skeletons in list view`; `EventPage.test.tsx` —
  `reads the event in the URL by id and paints a skeleton while it loads`.
- Empty: `DashboardPage.test.tsx` — `shows the empty state and Clear filters
  returns to an unfiltered URL`; `OrganizerPage.test.tsx` — `says No events yet.
  when the caller has none`; `BookingsPage.test.tsx` — `says there are no
  bookings yet and links back to the events, in both views`.
- Error: `DashboardPage.test.tsx` — `shows the fixed list error without the
  driver message, and Retry refetches`; `BookingsPage.test.tsx` — `reports a
  failed list with our copy and a Retry that refetches`; `BookingPanel.test.tsx` —
  `hides an unknown failure behind the generic message`.
- 403: `OrganizerPage.test.tsx` — `says you don't manage this event on a 403`,
  once in each of the edit, add-seats and delete describes.
- 404: `EventPage.test.tsx` — `treats a 404 as not found, with no retry` and
  `treats any 404 as not found, whatever the error code says`;
  `OrganizerPage.test.tsx` — `treats a 404 as already deleted and reports
  success`.
- 409: `BookingPanel.test.tsx` — `re-renders a stale 409 inline and keeps the
  form usable`; `OrganizerPage.test.tsx` — `explains a booked event and leaves
  the row in place`; `BookingsPage.test.tsx` — `keeps the dialog open and says
  the booking can no longer be cancelled`.

### 5.7 Idempotent booking

An `Idempotency-Key` exists for one claim: a client that retries must get the
booking it already made, not a second one. The claim is pinned at three levels.

Service, `apps/api/tests/unit/bookingService.test.ts` (`book with an Idempotency-Key`):

- `returns the row the key already made, without running the statement again`
- `does not turn any other failure into a replay` — only a unique violation is
  re-read; a different error stays an error rather than being disguised.

Wire, `apps/api/tests/unit/bookingRoutes.test.ts`
(`Idempotency-Key on POST /api/events/:id/book`):

- `returns the booking the key already made, without booking or spending budget`
  — `201`, the original row, `Idempotent-Replay: true`, `bookCalls` empty and
  `bookLimiter.keys` empty. No statement means no seat can move.
- `passes a well-formed key through on a first attempt and charges it` — the
  first attempt carries the key into the insert and spends one attempt.
- `leaves a first attempt without a key exactly as it was` — absent means the
  old behaviour, byte for byte.
- `answers 400 VALIDATION for a malformed key, after charging the attempt` —
  `400`, `fields.idempotencyKey`, one budget key, no booking call.
- `turns the losing side of a duplicate-key race into the winner's replay` —
  `replayMisses = 1` and a crafted `23505`: `201` with the winner's row,
  `Idempotent-Replay: true`, one insert attempt and two lookups.

Statement, `apps/api/tests/unit/bookingRepository.test.ts`:

- `carries the idempotency key in the same insert, so the index can refuse a replay`
- `binds null when the caller sent no key, so nulls never collide`
- `reads the booking the caller already made under this key` and
  `answers null when the key has never been seen`

The unique index on `(user_id, idempotency_key)` is a schema constraint, not a
test: it lives in `20261213134410_add_booking_idempotency_key`. The 400 for a
malformed key was also observed against the deployed Worker, not only in the
suite.

### 5.8 The edge cache

`apps/api/tests/unit/httpCache.test.ts` pins the parts that are pure functions:

- the cache key is normalised — sorted parameter names, lower-cased scheme and
  host, default port and trailing slash dropped, `+`/`%20` unified;
- no parameter is dropped, repeated names keep their value order, and distinct
  pages stay distinct;
- `resolveHttpCache` prefers the injected cache, falls back to `caches.default`
  when one exists, and answers `null` under node.

`apps/api/tests/unit/eventRoutes.test.ts` pins the behaviour over HTTP, in
`Cache-Control on the events routes` and `the Worker's own cache on the public
reads`:

- `lets a shared cache hold the three public reads for thirty seconds`
- `keeps the organizer console private and uncacheable`
- `keeps every write private and uncacheable` and
  `does not mark a refused write as cacheable either` — the directive is set
  before the auth guard, so a 403 carries it too;
- `serves a repeated list read from the cache without touching the repository` —
  after the first read, `count` and `page` are never called again and the body is
  identical;
- `treats a different parameter order as the same page`
- `serves a repeated by-id read without another findById`
- `neither reads nor writes the cache for a request carrying a token`
- `does not store a refused read` — a `404` is not cached and is marked private.

The limit is stated in §7: node has no `caches.default`, so the hit is proven
against the injected seam. The deployed Worker's header was observed live.

### 5.9 One-wait pagination

The page read used to be count → clamp → fetch, two Neon round trips in series.
Now the total and the requested page are asked for together and the clamp happens
when they arrive; only a request past the end costs a second read.

- `apps/api/tests/unit/eventService.test.ts` —
  `reads the total and the requested page at the same time` (the page is requested
  while the count is still in flight — sequential code would ask only after it
  settled) and `asks for the page once more only when it was past the end`.
- `apps/api/tests/unit/bookingService.test.ts` —
  `asks for the total and the page at the same time`,
  `asks for a second page only when the requested one was past the end`, and
  `clamps a page past the end to the last one`.
- The meta and clamping behaviour is unchanged: page 99 of a five-row catalogue
  still answers the last page, and an empty set still reports page 1.

### 5.10 The request log

`apps/api/tests/unit/requestLog.test.ts` reads the line as JSON and asserts its
shape, because the shape is the safety property:

- `writes a line with the actor id and role but never the email`
- `logs a refusal with its domain code, at info`
- `raises a 5xx to error level`
- `names the requests that matched no route, instead of a path`
- `samples uneventful reads, and never samples a slow one`
- `never samples a write or a refusal`
- `cannot log a body or an authorization header, because it never reads them` —
  the request carries an email, a password and a token, and none appears
- `swallows its own failures rather than breaking a response`
- `is mounted by the app and carries the real response through` — a real server,
  asserting the line names `/api/auth/login` and still omits the credentials

What these do not cover: the Worker's stdout. The specs capture the `write` seam;
in production the line goes to `console.log`/`console.error` and is read back with
`wrangler tail`, which is outside the suite.

## 6. Conventions when adding a test

- The repository's TDD rule is three commits: a failing test (`test: … (red)`),
  the implementation (`feat: …`), then a refactor. The red run must have happened;
  a red commit that was never executed is a lie (`AGENTS.md`).
- Put the rule where it is cheapest to prove. A pure function belongs in a unit
  file; an HTTP contract belongs in a route file with `createApp`; a component
  state belongs in jsdom.
- Do not add a fake behaviour the production code does not use. If a test needs
  a new outcome (a thrown driver error, a vanished row), add a lever to the fake
  and reset it in `beforeEach` — the `blockedByBookings` lever exists because an
  earlier monkey-patch leaked between cases (`decisions/phase-6-bookings.md`,
  issue 3).
- Never mock the repository when the point is Prisma mapping or driver error
  translation; use a `PrismaHandle`-shaped object and assert the mapping
  (`eventRepository.test.ts`, `userRepository.test.ts`).
- Name the test for the behaviour and the expected outcome. The hard-claim table
  in `TEST-REPORT.md` is the index; a rename there should be a deliberate,
  reviewable change.
- When the claim is "this did not happen", assert the counter, not only the
  status: a replay proves itself by `bookCalls` and `bookLimiter.keys` being
  empty, and a cache hit proves itself by `count`/`page` never being called. A
  status-only assertion passes for the wrong implementation too.
- Do not add network-dependent tests to the local suites. Anything that needs
  Postgres belongs in the CI integration layer described in §2.5.

## 7. Known gaps

These are the honest limits of the local suite at `6b62370`:

1. No committed integration suite. CI exists (`.github/workflows/ci.yml`, two
   required checks), but it is hermetic: no job in it runs against Postgres. The
   SQL predicates and the schema constraints are tested separately, and live
   behaviour is recorded in `decisions/`, but the two are not joined by an
   automated race test.
2. No coverage tooling. D24 describes a coverage artifact; no coverage script or
   workflow exists here, so no coverage percentage is reported anywhere.
3. The booking budget's literal value (20) is a constant, not a counted test, as
   described in §5.3.
4. The local suite cannot detect a driver-specific surprise (the `23505` vs
   `P2002` and `23001` vs `23503` class of bug) unless the test crafts that code;
   the repository tests do craft the codes that have actually occurred, and the
   500 log prints `code` and `meta` for the next unknown one.
5. The edge cache is not exercised in node. There is no `caches.default` under
   node, so the route spec injects a fake and proves the hit through it; the
   Worker's real cache store is only observable in production (the deployed
   `Cache-Control` header was checked by hand).
6. The request log's production sink is not tested. The specs capture the
   `write` seam; whether the line reaches Workers Logs is a platform fact, read
   back with `wrangler tail`.
