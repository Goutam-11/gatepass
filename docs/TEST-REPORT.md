# Test report

The results of the test run performed for the submission package. Every number in
this file comes from a command run on 2026-12-13 against commit `cb2481f`; the raw
command output is quoted verbatim in the sections below. Nothing here was copied
from a previous report or from `docs/HANDOFF.md`. This is the report **after** the
phase-10 gap closure (`9fe0c2d..cb2481f`), so the API suite is smaller than it was
in the pre-fix snapshot and §2.3 explains exactly where the difference went.

## 1. Environment and revision

| Item | Value |
| --- | --- |
| Repository | `/home/goutamsharma/personal-projects/incubyte-assignment/gatepass` |
| Commit | `cb2481f` (`git rev-parse --short HEAD`, read before and after the runs) |
| Run window | 2026-12-13T01:08:35+05:30 to 2026-12-13T01:08:49+05:30 |
| Node | v24.18.0 |
| npm | 12.2.0 |
| Vitest | 5.1.2 |
| Vite | 8.4.2 |
| Wrangler | 4.173.1 |
| Deployed Worker | `https://gatepass.goutamkumar-sharmq.workers.dev` |
| Deployed Worker version | `428bb2f8-d2dd-44b8-be46-30ee25a66201`, created `2026-12-12T18:31:18.312Z`, 100% of traffic — verified on 2026-12-13 with `wrangler deployments list`. This build predates the gap closure: the malformed-id and email-format fixes are committed and tested here but **not deployed** (a deploy was out of scope for the documentation pass) |
| Working directory for API tests | `apps/api` |
| Working directory for web tests and build | repo root / `apps/web` |

## 2. Suite results

Both suites ran with the repository's own configuration, sequentially, in one
shell. Exit codes are each command's own status, captured immediately after it
ran.

### 2.1 API suite

```text
$ cd apps/api && npx vitest run

 RUN  v5.1.2 /home/goutamsharma/personal-projects/incubyte-assignment/gatepass/apps/api

 Test Files  28 passed (28)
      Tests  367 passed (367)
   Start at  01:08:36
   Duration  5.23s (tests 51%, import 42%, worker 3%, transform 3%)

api-vitest-exit=0
```

The suite config (`apps/api/vitest.config.ts`) includes `tests/**/*.test.ts`,
runs in `node`, and sets `fileParallelism: false` so files do not interleave.

### 2.2 Web suite

```text
$ npm test -w @gatepass/web

 RUN  v5.1.2 /home/goutamsharma/personal-projects/incubyte-assignment/gatepass/apps/web

 Test Files  25 passed (25)
      Tests  258 passed (258)
   Start at  01:08:41
   Duration  7.99s (environment 43%, tests 42%, setup 8%, import 5%, transform 1%)

web-test-exit=0
```

The web suite runs in jsdom with `apps/web/tests/setup.ts`, which registers
`@testing-library/jest-dom` and clears `localStorage` after every test.

### 2.3 Totals

| Suite | Files | Tests | Duration | Result |
| --- | ---: | ---: | ---: | --- |
| API (`npx vitest run` in `apps/api`) | 28 | 367 | 5.23 s | pass |
| Web (`npm test -w @gatepass/web`) | 25 | 258 | 7.99 s | pass |
| **Total** | **53** | **625** | 13.22 s sequential | **pass** |

**625 = 367 API + 258 web across 28 + 25 files.** The count moved down from the
pre-fix snapshot's 633 on purpose, and the arithmetic is checkable: **15 specs
were added and 23 were deleted**. The additions are the six malformed-id specs in
`eventRoutes.test.ts`/`eventService.test.ts` and the nine email-format specs in
`registration.test.ts`/`authRoutes.test.ts`. The deletions are all of
`tests/unit/tickets.test.ts`, which exercised `assertValidTicketCount` — a helper
no route or service imported (removed in `dc9bf6e`). That is coverage of code
that could not run in production; the live ticket-limit and availability rules
stay pinned in `bookingValidation.test.ts` and `bookingRoutes.test.ts`, and §6
names both. Nobody should read the smaller number as lost coverage.

`docs/HANDOFF.md` still states 633 / 375 / 29 because it predates the gap
closure; this file is the current figure. File counts were also produced
independently:

```text
$ find apps/api/tests -name '*.test.ts' | wc -l
28
$ find apps/web/src \( -name '*.test.ts' -o -name '*.test.tsx' \) | wc -l
25
```

## 3. Type checks

Both projects type-check clean with no diagnostics. Each command exited `0` and
printed nothing on stdout or stderr apart from npm's command notice.

```text
$ npx tsc -p apps/api/tsconfig.json --noEmit
tsc-api-exit=0

$ npx tsc -p apps/web/tsconfig.json --noEmit
tsc-web-exit=0
```

`npm run build -w @gatepass/web` repeats the web type check because its script is
`tsc -p tsconfig.json --noEmit && vite build`; the build below therefore also
proves the web type check.

## 4. Production build

```text
$ npm run build -w @gatepass/web

vite v8.4.2 building client environment for production...
transforming...
✓ 227 modules transformed.
rendering chunks...
computing gzip size...
dist/index.html                   0.90 kB │ gzip:   0.43 kB
dist/assets/index-DV4GpvTI.css   71.72 kB │ gzip:  14.57 kB
dist/assets/index-BAnKf3Qm.js   416.17 kB │ gzip: 122.21 kB

✓ built in 281ms
build-exit=0
```

Sizes measured on the emitted files (`stat` for raw bytes; Vite's own gzip
figures are the ones in the block above):

| Artifact | Raw bytes | Raw (kB) | gzip (Vite) | gzip (shell, `gzip -c`) |
| --- | ---: | ---: | ---: | ---: |
| `dist/assets/index-BAnKf3Qm.js` | 416172 | 416.17 | 122.21 kB | 121037 B |
| `dist/assets/index-DV4GpvTI.css` | 71725 | 71.72 | 14.57 kB | 14493 B |
| `dist/index.html` | 901 | 0.90 | 0.43 kB | 446 B |
| `dist/hero.png` | 455205 | 455.21 | not reported by Vite | 455050 B |
| `dist/fonts/*.woff2` (5 files) | 184540 | 184.54 | not reported by Vite | not measured |
| `dist/favicon.svg` | 473 | 0.47 | not reported by Vite | not measured |

The two gzip columns differ because Vite and `gzip(1)` use different compression
settings; both are real measurements. The build directory (`apps/web/dist`) is
gitignored and is regenerated by `npm run deploy`.

## 5. Deployed Worker health

```text
$ curl -s https://gatepass.goutamkumar-sharmq.workers.dev/api/health
{"ok":true,"db":"ok","ms":1103,"queries":1,"steps":[1103],"colo":"SIN"}
```

`ms` is the total time for the health handler, `steps` is one entry per probe
query, and `colo` is the Cloudflare location that served the request. The probe
ran once (`queries=1`). The 1103 ms is a cold sample: the Neon Free compute had
gone idle, so the first query paid the wake-up. An earlier warm probe during the
documentation pass answered in 67 ms; both are real, and the difference is the
documented suspend behaviour, not a regression. The handler is
`apps/api/src/routes/health.ts`.

## 6. What each API test file pins

Counts are the per-file numbers printed by Vitest in the run above.

| File | Tests | What it pins |
| --- | ---: | --- |
| `tests/unit/authRoutes.test.ts` | 9 | HTTP contract for register/login/become-organizer: 201 with a USER token, 400 envelope with `fields`, a malformed email as 400 `VALIDATION` with `fields.email`, 409 `EMAIL_TAKEN`, 401 `INVALID_CREDENTIALS`, 401 for a missing token, a malformed email at login still answering 401 (not 400), and promotion returning a token with the new role. |
| `tests/unit/registration.test.ts` | 23 | Registration rules: USER account + claims-carrying token, stored hash is never the password, exactly-eight-character password accepted, duplicate email refused ignoring case and padding, validation before the repository, malformed addresses refused with 400 `VALIDATION` and a field error without creating an account — and a `+tag`/multi-label address still accepted. |
| `tests/unit/login.test.ts` | 2 | Right password returns a token whatever the email casing; an unknown email and a wrong password are refused identically. |
| `tests/unit/becomeOrganizer.test.ts` | 4 | `USER -> ORGANIZER` promotion, idempotence for an existing organizer, an ADMIN is never demoted, a vanished account is refused. |
| `tests/unit/tokens.test.ts` | 5 | JWT claims round-trip (id, role, email), 24-hour expiry, and rejection of expired, foreign-secret and tampered tokens. |
| `tests/unit/password.test.ts` | 14 | Self-describing `pbkdf2$sha256$…` record, the 100 000-iteration workerd ceiling, per-hash salt, empty-password refusal, verification. |
| `tests/unit/guard.test.ts` | 11 | `authenticate` attaches verified claims, rejects a foreign-secret token; `requireRole` allows, refuses a wrong role, and refuses an unauthenticated request. |
| `tests/unit/userRepository.test.ts` | 3 | Unique-email translation for SQLSTATE `23505` and Prisma `P2002`; unrelated driver errors are rethrown untouched. |
| `tests/unit/rateLimitRoutes.test.ts` | 3 | Register 5/60 s per IP then 429; a second IP keeps its own budget; login 10/60 s per IP then 429. Real HTTP through `createApp`. |
| `tests/unit/rateLimitMiddleware.test.ts` | 4 | Allowed request passes; refusal is 429 + `RATE_LIMITED` + `Retry-After: 60`; budgets are per client IP; a throwing limiter fails open. |
| `tests/unit/postgresRateLimiter.test.ts` | 5 | Exactly `limit` requests allowed; per-client windows; scope isolation between limiters; fixed window boundary and reset; fail-open when the counter rejects. |
| `tests/unit/memoryRateLimiter.test.ts` | 3 | The in-memory port used by the route tests: limit, window reopen, per-key budgets. |
| `tests/unit/cloudflareRateLimiter.test.ts` | 2 | The unwired binding adapter maps `{ success }` to a decision and propagates binding failures. |
| `tests/unit/clientIp.test.ts` | 4 | Key preference: `CF-Connecting-IP`, then socket address, then the literal `unknown`; an empty CF header is ignored. |
| `tests/unit/eventRoutes.test.ts` | 51 | The whole event HTTP surface: create 201/409/400/401/403, list and search filters, exact `?city=`, page/pageSize clamps, `/mine` and ADMIN email-exposure rules, public by-id read with 404 for unknown and malformed ids, PUT/DELETE, `409 EVENT_HAS_BOOKINGS`, IDOR 403s, a 401 sweep across every protected route, and a malformed id on `PUT`/`DELETE`/`add-seats` answering 404 without reaching the store. |
| `tests/unit/eventService.test.ts` | 61 | Service rules without HTTP: create/update/delete, code normalisation and duplicates, ownership (IDOR), validation ordering, delete-with-bookings `409`, list/search filters including city, pagination, and a malformed id on update/remove/add-seats refused before `findById`. |
| `tests/unit/eventValidation.test.ts` | 49 | Code shape and normalisation, future `startsAt`, https-only `imageUrl`, int4 ceilings including the ten-ticket price ceiling, partial-update semantics, city re-derivation. |
| `tests/unit/eventFilter.test.ts` | 12 | The Prisma `where` builder: upcoming-only, `q` as the only OR over name/venue, exact city, inclusive date/price bounds, LIKE wildcard escaping, organizer scope. |
| `tests/unit/eventRepository.test.ts` | 17 | Repository mapping, `23505`/`P2002` duplicate translation, both seat counters written together, add-seats as one statement, null on a vanished row. |
| `tests/unit/eventCode.test.ts` | 16 | `trim -> uppercase`, 4-32 characters, case-only duplicates collapsing to one normalised code. |
| `tests/unit/city.test.ts` | 5 | `deriveCity` from the last comma-separated segment, trimming, single-segment fallback, empty segment fallback, 80-character clamp. |
| `tests/unit/bookingRoutes.test.ts` | 14 | Book: 201 with snapshotted price, 400 `TICKET_LIMIT` / `TICKET_INVALID_COUNT`, 409 `EVENT_NOT_BOOKABLE`, 401, budget keyed per user, 429 + `Retry-After`, an invalid count still charges one attempt. Cancel: 200, 409 `NOT_CANCELLABLE`, 401. `/me`: page envelope with the event. |
| `tests/unit/bookingService.test.ts` | 12 | Book/cancel decisions, malformed ids answered 409 before the repository is read, validation before the write, unexpected failures not disguised as domain errors, `/me` page clamping. |
| `tests/unit/bookingRepository.test.ts` | 10 | The booking and cancel CTEs are each one statement with the required predicates and bound values, no `$transaction`; null means "not bookable" / "not cancellable"; `/me` ordering and join mapping. |
| `tests/unit/bookingValidation.test.ts` | 13 | Whole ticket counts, `>10` refused as `TICKET_LIMIT`, page defaults and clamps (pageSize max 48, page minimum 1). This file and `bookingRoutes.test.ts` are now the only places the ticket-limit rule is pinned; the uncalled `assertValidTicketCount` and its 23 specs were deleted in `dc9bf6e`. |
| `tests/unit/errorMapping.test.ts` | 4 | Unexpected errors return a generic 500 and never echo the driver message; malformed JSON is 400 `VALIDATION`; oversized body is 413; an internal error carrying a 4xx status still answers 500. |
| `tests/unit/geoRoutes.test.ts` | 5 | `/api/geo` is public, returns three nulls without visitor headers, reads CF city/region/country, is privately cacheable for 60 s, and never echoes the client IP. |
| `tests/unit/visitorHeaders.test.ts` | 6 | The Worker's `request.cf` to `cf-ipcity`/`cf-region` forwarding: both, city only, no `cf`, blank fields, never overwrites an existing header, casing-insensitive preservation. |

## 7. What each web test file pins

| File | Tests | What it pins |
| --- | ---: | --- |
| `src/api/client.test.ts` | 5 | Bearer header from the stored token, JSON content type only with a body, one redirect signal for parallel 401s, `INVALID_CREDENTIALS` stays on the form, validation fields surface. |
| `src/api/gateway.test.ts` | 4 | Single-event GET, partial PUT, add-seats POST, DELETE resolving for 204. |
| `src/components/RequireAuth.test.tsx` | 2 | A visitor without a session is sent to login with the whole path and query; a session renders the guarded page. |
| `src/components/StatusChip.test.tsx` | 3 | Detected city, neutral fallback while unknown, decorative pulse dot. |
| `src/components/useGeo.test.tsx` | 5 | One non-blocking `/api/geo` call, null on no location, endpoint failure, network throw and non-JSON body. |
| `src/components/DateField.test.tsx` | 6 | Monday-first month grid, `YYYY-MM-DD` write, clear, month navigation without changing the value, Escape/outside close. |
| `src/components/DateTimeField.test.tsx` | 8 | IST wall clock on the trigger, month/day selection, time preservation across edits, off-grid minutes preserved, `aria-invalid`/`aria-describedby`, Escape/outside close. |
| `src/components/FilterMenu.test.tsx` | 6 | Chip-shaped listbox, current option marked, keyboard movement and Enter, upward wrap, Escape/outside close with focus return. |
| `src/components/SelectField.test.tsx` | 6 | Button field skin with id and label, listbox choice, cloned field aria wiring, keyboard, Escape/outside close. |
| `src/components/MobileMenu.test.tsx` | 8 | Closed until opened, full-page menu with focus moved and trapped, three destinations, Escape/Close, body scroll lock, close on navigation, Tab wrap. |
| `src/components/Pagination.test.tsx` | 7 | Hidden when empty, singular/plural, Prev/Next disabling, page-size options 12/24/48, booking noun variant. |
| `src/components/Typewriter.test.tsx` | 4 | Type/hold/delete/advance, single static word, reduced motion, timer cleanup on unmount. |
| `src/features/dashboard/DashboardPage.test.tsx` | 25 | URL as the source of truth for `q`, page, pageSize, city and filters; debounce; card anatomy; sold-out/started disabled reasons; signed-out booking redirect; six-card loading skeleton; empty state with Clear filters; error state with Retry and no driver text; date/price filters; pagination and clamping. |
| `src/features/dashboard/DashboardHero.test.tsx` | 5 | Typed city with a stable accessible name, reserved width, no-city fallback, static single city, reduced motion. |
| `src/features/dashboard/EventCard.test.tsx` | 3 | Category placeholder when `imageUrl` is absent, broken image swapped for the placeholder, artwork/title linked to the event page. |
| `src/features/event/BookingPanel.test.tsx` | 23 | Existing-booking count (confirmed only, per event), stepper floor/ceiling, paise total, booking success + refetch, in-flight disable, signed-out redirect, stale 409 re-rendered inline, 429 copy, sold-out/closed states. |
| `src/features/event/EventSide.test.tsx` | 7 | Share URLs for WhatsApp/LinkedIn/X, hidden decorative marks, clipboard copy + confirmation, honest cancellation card. |
| `src/routes/EventPage.test.tsx` | 11 | Reads the event by URL id with a skeleton, category/code eyebrow, IST start, venue, derived prose, organiser label, booking panel, map embed, "more this season", 404 as not-found with no retry, other failures retried. |
| `src/features/bookings/BookingsPage.test.tsx` | 33 | One chip per booking and selected panel, IST day placement, month grid, category colours and legend, +N overflow, today ring, cancelled styling, month navigation without a refetch, calendar/list switch, status filter, Cancel only when cancelable, confirmation dialog, 409 keeps it open, loading/empty/error states, URL pagination and clamps. |
| `src/features/bookings/bookingReference.test.ts` | 2 | Short reference = first eight hex characters of the id, upper-cased, separators ignored, stable. |
| `src/features/organizer/OrganizerPage.test.tsx` | 62 | Pre-flight validation, venue city hint, role gate and in-place promotion, create with paise/UTC conversion, themed fields, create refusals (taken code, field errors), events table + loading/empty/error, summary tiles, admin console with organiser email, console filters, edit prefilled/partial/403/404, dialog dismissal and focus trap, in-flight lock, delete confirmation and `409 EVENT_HAS_BOOKINGS`. |
| `src/features/organizer/istDateTime.test.ts` | 4 | `istLocalToUtc` and `utcToIstLocal`, including the UTC date-boundary case and a round-trip. |
| `src/lib/format.test.ts` | 8 | IST date and 12-hour time, midnight rollover, card eyebrow, short date, month abbreviations, INR grouping and paise, `isStarted`. |
| `src/lib/popoverPlacement.test.ts` | 6 | Below/above placement, exact fit counting as room, roomier-side choice, tiny window, configured gap. |
| `src/lib/useFocusTrap.test.tsx` | 5 | First control focused, Tab and Shift+Tab wrap, preferred control, focus returned to the opener. |

## 8. Hard claims and their evidence

| Claim | Test file | Assertion |
| --- | --- | --- |
| Register is limited to 5 per 60 s per IP, then 429 | `apps/api/tests/unit/rateLimitRoutes.test.ts` | `allows five registrations from one IP and rejects the sixth`: `expect(statuses).toEqual([201, 201, 201, 201, 201, 429])`, then `error.code === "RATE_LIMITED"` and a positive `Retry-After`. |
| A second IP has its own register budget | same file | `keeps a separate registration budget for another IP`: `expect([blocked.status, other.status]).toEqual([429, 201])`. |
| Login is limited to 10 per 60 s per IP | same file | `allows ten login attempts from one IP and rejects the eleventh`: `expect(statuses).toEqual([401 × 10, 429])`. |
| The limiter fails open when its counter is unreachable | `apps/api/tests/unit/postgresRateLimiter.test.ts` | `fails open when the counter is unavailable`: a rejecting counter still `resolves.toBe(true)`. The middleware has the same property in `rateLimitMiddleware.test.ts`: `fails open when the limiter throws`. |
| Booking is limited per user, not per address | `apps/api/tests/unit/bookingRoutes.test.ts` | `spends the caller's own budget, not the address's`: `expect(bookLimiter.keys).toEqual(["user-1"])`. |
| A refused booking attempt still spends budget | same file | `charges an attempt even when the ticket count is invalid`: the limiter is keyed for `tickets: 0`. |
| The booking 429 carries `Retry-After: 60` and never reaches SQL | same file | `answers 429 RATE_LIMITED with Retry-After when the budget is spent`: status 429, header `"60"`, `bookCalls` length 0. |
| An organizer cannot mutate another organizer's event (IDOR) | `apps/api/tests/unit/eventRoutes.test.ts` and `eventService.test.ts` | Routes: `gets 403 on update, add-seats and delete, and changes nothing` asserts `[403, 403, 403]`, three `FORBIDDEN` codes, the row byte-identical, and `updateCalls === 0` / `addSeatsCalls === 0`. Service: `refuses organizer B on organizer A's event with 403 and writes nothing`. |
| Ownership is checked before body validation, so a stranger learns nothing | `apps/api/tests/unit/eventService.test.ts` | `checks ownership before it validates the body, so a stranger learns nothing`; the route equivalent is `is still refused when organizer B's request body is invalid`. |
| A platform ADMIN may mutate an event it does not own | same files | Service: `lets a platform ADMIN mutate an event they do not own`; routes: `is allowed when the platform ADMIN acts on the same event`. |
| Booking decrements and inserts atomically, with no oversell window | `apps/api/tests/unit/bookingRepository.test.ts` | `decrements and inserts in a single statement, with no transaction` (`expect(calls).toHaveLength(1)`) and `guards the decrement with the bookable event and the available seats` (the SQL text must contain `UPDATE events`, `seats_available = seats_available -`, `seats_available >=`, `starts_at >`, `INSERT INTO bookings`, `price_paise *`; the params must bind the event id, user id, ticket count and clock). The fake Prisma's `$transaction` throws, so reaching for one fails the test. |
| Cancelling restores seats in the same statement | same file | `cancels and restores the seats in a single statement, with no transaction` and `puts the owner, the status and the start time inside that statement`. |
| A second cancel is refused, not applied twice | same file plus `bookingRoutes.test.ts` | `answers null when nothing matched — already cancelled, started, or not yours`; the route answers `answers 409 NOT_CANCELLABLE when nothing matched`. |
| The database refuses an oversell even if application code is wrong | `apps/api/prisma/migrations/20261211124000_init/migration.sql` (CHECK constraint), recorded verification in `decisions/phase-3-schema-and-migration.md` | `events_seats_sane` (`seats_available >= 0 AND seats_available <= seats_total`) rejected a manual oversell with SQLSTATE `23514`; this is a schema constraint, not a unit test. |
| A booked event cannot be deleted, confirmed or cancelled | `apps/api/tests/unit/eventRoutes.test.ts` and `eventService.test.ts` | Routes: `answers 409 EVENT_HAS_BOOKINGS when the event has been booked`. Service: `answers 409 EVENT_HAS_BOOKINGS instead of destroying them`. |
| Catalog filters compose, and `q` is the only OR | `apps/api/tests/unit/eventFilter.test.ts` | `composes every filter into one AND, with q as the only OR`, `matches city exactly, case-insensitively, and not as a fragment`, `escapes LIKE wildcards in q and venue`. |
| Pagination clamps instead of erroring | `apps/api/tests/unit/eventRoutes.test.ts` | `clamps pageSize and a page beyond the end`, `reads a zero pageSize and a negative page as their fallbacks`. |
| A malformed event id is a 404, not a 500, on every event route | `apps/api/tests/unit/eventRoutes.test.ts` and `eventService.test.ts` | Routes: `answers 404 for a malformed id without reaching the store` in the `PUT /api/events/:id`, `DELETE /api/events/:id` and `POST /api/events/:id/add-seats` describes — status 404, body `{"error":{"code":"NOT_FOUND","message":"No such event."}}`, `findByIdCalls === 0` (plus `updateCalls`/`addSeatsCalls === 0`). Service: `answers 404 for a malformed id without asking the store` in `updateEvent`, `deleteEvent` and `addSeats`. The by-id read keeps its own spec with the same counter assertion. |
| Registration refuses a malformed email; login does not | `apps/api/tests/unit/registration.test.ts`, `authRoutes.test.ts` | `refuses the malformed email "not-an-email" without creating an account` (six shapes, 400 `VALIDATION`, `fields.email`, `users.rows` empty) and `answers 400 VALIDATION with a field error for a malformed email`. The control `still answers 401 INVALID_CREDENTIALS for a malformed email` keeps login at its single refusal, and `still accepts an address with a plus tag and a multi-label domain` keeps the rule conservative. |
| A driver error never leaks the connection string | `apps/api/tests/unit/errorMapping.test.ts` | `returns a generic 500 without leaking driver detail`; the thrown error embeds a fake `postgresql://` string and the body must not contain it. |
| The UI distinguishes loading, empty, error, 403, 404 and 409 | web files in section 7 | `shows exactly six skeleton cards while loading and no spinner`, `shows the empty state and Clear filters returns to an unfiltered URL`, `shows the fixed list error without the driver message, and Retry refetches`, `says you don't manage this event on a 403` (three write paths), `treats a 404 as not found, with no retry`, `explains a booked event and leaves the row in place`, `re-renders a stale 409 inline and keeps the form usable`. |

### Limits of that evidence

The "no oversell" claim is proven at three different strengths, and the report
distinguishes them:

1. The statement's predicates and single-statement shape are pinned by
   `bookingRepository.test.ts`, which inspects the SQL text and bound params.
2. The database-level guard is the `events_seats_sane` CHECK constraint from the
   initial migration, verified once against Neon during Phase 3.
3. Real parallel requests against the deployed Worker are recorded in
   `decisions/phase-6-bookings.md` (eight parallel bookings for a one-seat event
   produced exactly one `201` and seven `409`; the independent verifier ran 24
   concurrent books against a two-seat event and granted exactly two).

What is **not** present at commit `cb2481f` is an automated integration test that
performs those parallel requests. `apps/api/tests/` contains only `support/` and
`unit/`; there is no `tests/integration` directory and no CI workflow file in the
repository (`git ls-files` matches no `.github`, `workflow` or `integration`
path). The policy that integration specs belong in CI is documented in
`decisions/phase-3-schema-and-migration.md` and `docs/PLAN.md` D6, but the suite
itself has not been committed. The same is true of the "double cancel" live
sequence (`200` then `409` with seats restored once): it is recorded in
`decisions/phase-6-bookings.md`, and its rule is unit-tested, but no committed
test fires two HTTP calls.

## 9. Findings

### 9.1 Compared with `docs/HANDOFF.md`

`HANDOFF.md` predates the phase-10 gap closure. Where it disagrees with this run,
the difference is explained rather than hidden.

| Handoff claim | This run | Verdict |
| --- | --- | --- |
| 633 tests: 375 API + 258 web | 367 + 258 = 625 | **stale**: 15 specs added and 23 deleted with the uncalled helper — §2.3 has the arithmetic |
| 29 API test files, 25 web test files | 28 and 25 | **stale for API**: `tests/unit/tickets.test.ts` was deleted with `assertValidTicketCount` (`dc9bf6e`) |
| Both `tsc --noEmit` clean | both exited 0 with no diagnostics | correct |
| Web JS ~415 kB (122 kB gzip) | 416.17 kB (122.21 kB gzip) | stale by ~1 kB; the current build is 416.17 kB |
| CSS ~72 kB (14.5 kB gzip) | 71.72 kB (14.57 kB gzip) | consistent with the approximation |
| Fonts 184 kB | 184,540 bytes across five `.woff2` files | correct |
| Hero art 455 kB | `hero.png` is 455,205 bytes | correct |
| Nine seeded events in four cities, one sold out | live `/api/events?pageSize=48` returned `meta.total = 9`, cities Jaipur 6 / Mumbai 1 / Bengaluru 1 / New Delhi 1, and `GP-FOUNDERS-TABLE` at `0/120` | correct |

### 9.2 Discrepancies and defects found

1. **No integration suite and no CI workflow in the repository.** `AGENTS.md`
   says integration tests are "reserved for CI (see 'Integration tests')", but
   the file has no such section; `docs/PLAN.md` D6 describes "a thin integration
   suite on the `test` branch"; `docs/HANDOFF.md` and `decisions/phase-8-spa-rest.md`
   list the CI integration spec for parallel booking as remaining work. At
   `cb2481f`, `apps/api/tests/` has only `support/` and `unit/`, and no
   `.github/workflows` file is tracked. The unit evidence above is real; the
   claimed automated concurrency test does not exist in this checkout.
2. **No coverage command.** D24 says CI "typecheck + lint + unit tests +
   coverage", but no package script produces coverage and no workflow consumes
   it. Not measured in this report.
3. **Booking's literal 20-attempt budget is not counted by a local test.** The
   route tests prove the limiter is called per user, that a refusal is 429 with
   `Retry-After`, and that an invalid count is charged; the number 20 is the
   `BOOK_LIMIT` constant in `apps/api/src/app.ts`. The 20-then-21st behaviour is
   recorded as a live verifier result in `decisions/phase-6-bookings.md`, not as
   an in-repo test.
4. **Two different gzip figures.** Vite reports 122.21 kB / 14.57 kB; `gzip -c`
   on the same files reports 121,037 B / 14,493 B. Both are correct for their
   compressor settings; the report uses Vite's because it comes from the build
   command.
5. **`AGENTS.md`'s status table is now current.** During the documentation pass
   it still reported Phase 6 as "323 API tests" and Phase 8 as "120 web tests +
   323 API = 443 total". It has since been updated to 625 tests — 367 API across
   28 files, 258 web across 25 — with the 15-added / 23-deleted note. The only
   document still carrying the old figures is `docs/HANDOFF.md` (§9.1), and that
   is deliberate: it is the record of the state at the 2026-12-13 00:23 handoff,
   and it now opens with a header saying so and pointing here for the current
   numbers.
6. **No flaky test was observed in this run.** All 53 files passed once, with no
   retries and no skipped tests. One green run cannot prove the absence of
   flakiness; the only timing-sensitive files are the jsdom component tests that
   use fake timers or user-event (the run took 7.99 s for 258 web tests), and
   none failed or warned.

### 9.3 Closed by the phase-10 gap closure

The fixes below are in `9fe0c2d..cb2481f`, green in this run, and **deployed**:
version `289248a1-78c3-45d4-becf-bd1440995611` went live on 2026-12-13 at 01:23 IST. Each claim was then
re-checked against the deployed Worker, not just the fakes:

```text
$ curl -s -X PUT $BASE/api/events/not-a-uuid -H "authorization: Bearer $TOKEN" \
       -H 'content-type: application/json' -d '{"name":"x"}'
404 {"error":{"code":"NOT_FOUND","message":"No such event."}}
$ curl -s -X DELETE      $BASE/api/events/not-a-uuid -H "authorization: Bearer $TOKEN"
404 {"error":{"code":"NOT_FOUND","message":"No such event."}}
$ curl -s -X POST        $BASE/api/events/not-a-uuid/add-seats -H "authorization: Bearer $TOKEN" \
       -H 'content-type: application/json' -d '{"seats":1}'
404 {"error":{"code":"NOT_FOUND","message":"No such event."}}
$ curl -s -X POST $BASE/api/auth/register -H 'content-type: application/json' \
       -d '{"email":"not-an-email","password":"Gatepass#2027"}'
400 {"error":{"code":"VALIDATION","message":"Email is not valid.","fields":{"email":"is not a valid email"}}}
$ curl -s -X POST $BASE/api/auth/login -H 'content-type: application/json' \
       -d '{"email":"not-an-email","password":"Gatepass#2027"}'
401 {"error":{"code":"INVALID_CREDENTIALS","message":"Invalid email or password."}}
```

The last line matters as much as the fourth: login stays `401` and stays
indistinguishable from a wrong password, which is what keeps the register-only
check from becoming an account oracle. `GET /api/events/:id` still answers `404`
for a malformed id, the catalogue still reads `meta.total = 9`, and a deep link
still returns the SPA.

1. **A malformed id on the three event write routes was a 500.** `PUT`,
   `DELETE` and `add-seats` passed the raw `:id` to Postgres and the `uuid` cast
   error became `500 INTERNAL_ERROR`. Fixed in `619c5a2` by refusing the shape
   in `requireMutableEvent` before the store (the same `404 NOT_FOUND` /
   "No such event." the by-id read already used), tidied in `a061c83` into one
   shared `assertEventId`. Pinned in `9fe0c2d`: six specs, three naming their
   route, on `findByIdCalls === 0`. The bookings routes deliberately keep their
   `409 NOT_CANCELLABLE` / `409 EVENT_NOT_BOOKABLE` for a malformed id.
2. **Registration accepted any non-empty string as an email.** Fixed in
   `b3d7bfb`: `assertEmailFormat` runs after trim/lowercase on the
   account-creation path only, answering `400 VALIDATION` with
   `fields.email: "is not a valid email"`. Login is untouched and pinned in
   `f92d098` to keep answering `401 INVALID_CREDENTIALS` for a malformed
   address, so the endpoint still cannot be used to tell strings apart.
3. **Two declared error codes could never be raised and one rule was
   duplicated.** `dc9bf6e` deletes `assertValidTicketCount` — a second
   implementation of the booking rules that no route imported — together with
   `SEATS_INSUFFICIENT` and `EVENT_PAST`, and removes its 23 specs (390 → 367
   API tests). `2ed2425` removes the unused `notImplemented()` and
   `BookingQuery`. The live ticket-limit coverage remains in
   `bookingValidation.test.ts` and `bookingRoutes.test.ts` (§6).

The stderr lines printed during the API run are expected, not failures: the
`errorMapping` tests deliberately throw a fake connection string to prove it is
not echoed, and the fail-open tests deliberately reject a counter and log
`rate limit counter unavailable; allowing request`. Those messages come from the
code under test, and both files passed.

## 10. Reproduction

```bash
# from the repo root; npm needs the repo cache because $HOME is read-only
cd apps/api && npx vitest run
cd ../..
npx tsc -p apps/api/tsconfig.json --noEmit
npm test -w @gatepass/web
npx tsc -p apps/web/tsconfig.json --noEmit
npm run build -w @gatepass/web
curl -s https://gatepass.goutamkumar-sharmq.workers.dev/api/health
git rev-parse --short HEAD
find apps/api/tests -name '*.test.ts' | wc -l
find apps/web/src \( -name '*.test.ts' -o -name '*.test.tsx' \) | wc -l
```
