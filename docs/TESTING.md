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
| API suite | `cd apps/api && npx vitest run` | 28 files, 367 tests |
| API watch mode | `cd apps/api && npx vitest` | same files, reruns on change |
| API type check | `npx tsc -p apps/api/tsconfig.json --noEmit` | clean |
| Web suite | `npm test -w @gatepass/web` | 25 files, 258 tests |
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
  process-wide module state and are cheap enough (5.23 s for 28 files) that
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
`tests/unit/password.test.ts`.

They prove one rule per test against plain values or a small seam (an injected
clock, a fake counter). They are fast and precise, and they are where boundary
conditions live: the 4-to-32-character event code, the 80-character city clamp,
the ten-ticket cap, expiry and tampering, the fixed-window boundary. The
ten-ticket cap is pinned in `bookingValidation.test.ts` (the refusal) and
`bookingRoutes.test.ts` (the `400 TICKET_LIMIT` over HTTP); the uncalled
`assertValidTicketCount` and its 23 specs were deleted in `dc9bf6e`, so there is
no longer a second, unreachable copy of that rule to test.

### 2.2 Service tests against faked repositories

Examples: `tests/unit/eventService.test.ts` (61 tests),
`tests/unit/bookingService.test.ts` (12), `tests/unit/registration.test.ts` (23),
`tests/unit/login.test.ts` (2), `tests/unit/becomeOrganizer.test.ts` (4).

They prove the application rules with the persistence boundary replaced:
ownership and IDOR, validation ordering, the `409` decisions, code
normalisation, city re-derivation, pagination clamps. The fakes are not mocks of
individual calls; they are small in-memory implementations of the repository
interfaces, so a test exercises the real service code and the real branching.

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
envelope, headers — which is what the SPA and the Bruno collection consume.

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

The repository at `cb2481f` does not contain that suite yet.
`apps/api/tests/` holds only `support/` and `unit/`; there is no
`tests/integration` directory and no `.github/workflows` file. The statements
above describe the intended CI layer, not something this checkout runs. The
consequence is spelled out in §5.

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
fast (5.23 s for the API suite), and a reviewer needs no credentials to run them.

## 4. The fakes and the `createApp(config)` seams

### 4.1 The fake repositories

| File | Double | Models | Deliberately does not model |
| --- | --- | --- | --- |
| `apps/api/tests/support/fakeUsers.ts` | `FakeUserRepository` | In-memory users, the unique email index (`DuplicateEmailError`), find-by-email/id, role update. | Password hashing, timestamps, database errors. |
| `apps/api/tests/support/fakeEvents.ts` | `FakeEventRepository` | The unique event-code index (`DuplicateEventCodeError`), search predicates (q over name/venue, venue contains, exact city, category, inclusive date/price bounds), upcoming filter, organizer scope, ordering, page slicing, `pageWithOrganizer`'s address join, counters (`createCalls`, `updateCalls`, `addSeatsCalls`, `findByIdCalls`) and a `blockedByBookings` lever. It mints uuid-shaped ids so a test cannot pass on an id the real `uuid` column would refuse. | SQL semantics, transactions, the `ON DELETE RESTRICT` constraint, timestamp precision. |
| `apps/api/tests/support/stubBookings.ts` | `StubBookingRepository` | Records every `book`/`cancel`/`pageByUser` call and returns canned rows. The booking rules live in SQL, so this is a stub, not a fake: it drives outcomes (a row, no row, a thrown error) rather than reimplementing the predicate. | The CTE itself; that is covered by the SQL text and parameter assertions in `bookingRepository.test.ts`. |

Additional doubles live inside the test files that need them, and are
intentionally not shared:

- `bookingRoutes.test.ts` defines `bookLimiter`, an object with `allowed`, `keys`
  and `check(key)`, so the test can prove the budget key is the user id and can
  force the `429` branch without making twenty requests.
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
| Book 20 per 60 s per user | same adapter, `scope: "book"`, `BOOK_LIMIT = 20`, mounted after authentication and keyed by `req.user.id` | `bookingRoutes.test.ts` — `spends the caller's own budget, not the address's` (`bookLimiter.keys === ["user-1"]`); `answers 429 RATE_LIMITED with Retry-After when the budget is spent` (`429`, `retry-after: 60`, no repository call); `charges an attempt even when the ticket count is invalid` |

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
- Do not add network-dependent tests to the local suites. Anything that needs
  Postgres belongs in the CI integration layer described in §2.5.

## 7. Known gaps

These are the honest limits of the local suite at `cb2481f`:

1. No committed integration suite and no CI workflow, so no test in this
   checkout runs against Postgres. The SQL predicates and the schema constraints
   are tested separately, and live behaviour is recorded in `decisions/`, but the
   two are not joined by an automated race test.
2. No coverage tooling. D24 describes a coverage artifact; no coverage script or
   workflow exists here, so no coverage percentage is reported anywhere.
3. The booking budget's literal value (20) is a constant, not a counted test, as
   described in §5.3.
4. The local suite cannot detect a driver-specific surprise (the `23505` vs
   `P2002` and `23001` vs `23503` class of bug) unless the test crafts that code;
   the repository tests do craft the codes that have actually occurred, and the
   500 log prints `code` and `meta` for the next unknown one.
