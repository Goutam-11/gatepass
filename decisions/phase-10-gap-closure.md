# Phase 10 — the gap closure

**Objective:** close the three code defects the documentation pass wrote down instead of
fixing — the two real ones and the dead code around them — without widening the API contract
and without touching the docs the lead rewrites from these numbers. Entering state: `main` at
`7aaa312`, 633 tests green (375 API / 258 web), both `tsc --noEmit` clean.

## Implemented

Seven commits, `9fe0c2d..2ed2425`:

| Behaviour | Red | Green | Refactor |
| --- | --- | --- | --- |
| A malformed event id on the three write routes | `9fe0c2d` | `619c5a2` | `a061c83` |
| Registration refuses a malformed email | `f92d098` | `b3d7bfb` | — |

| Dead code | Commit |
| --- | --- |
| The uncalled ticket-count helper and its two error codes | `dc9bf6e` |
| `notImplemented()` and `BookingQuery` | `2ed2425` |

What changed:

- **Defect 1.** `requireMutableEvent` — the one ownership read shared by `PUT /api/events/:id`,
  `DELETE /api/events/:id` and `POST /api/events/:id/add-seats` — now refuses an id that is not a
  uuid before it calls `findById`, answering the resource's `404 NOT_FOUND` / "No such event."
  The read path had done this since the Phase 9 follow-up; the write paths had not. One guard
  covers three routes because they already share the read. `a061c83` extracts the duplicated
  two-line check into `assertEventId`, so the read and the writes cannot drift again.
  **D32 is amended in `619c5a2`**, as the conventions require, and no longer calls this a known
  gap.
- **Defect 2.** `createAuthService.register` runs `assertEmailFormat` after `normalizeEmail`:
  `^[^\s@]+@[^\s@]+\.[^\s@]+$`. `not-an-email`, `asha@`, `@example.com` and `asha@example` now
  answer `400 VALIDATION` with `fields.email`; `+` tags and multi-label domains still register.
  No new error code. `normalizeEmail` itself is untouched, so **login** keeps answering
  `401 INVALID_CREDENTIALS` for every unknown or malformed address.
- **Defect 3.** `assertValidTicketCount` and its spec are gone, and `SEATS_INSUFFICIENT` /
  `EVENT_PAST` leave the `ErrorCode` union. `MAX_TICKETS_PER_BOOKING` stays, because
  `events/validation.ts` and `bookings/validation.ts` import it. The unused `notImplemented()`
  and `BookingQuery` are gone too.
- **Records.** This file and its row in [`README.md`](README.md). Nothing under `docs/` moved in
  this phase except the one D32 sentence, because the lead owns the rest and rewrites it from
  these numbers.

## Issues

**1. The status assertion was green; only the store counter was red.**
The obvious test — "`PUT /api/events/does-not-exist` answers 404" — passes before the fix. The
fake repository returns `null` for any id, so the service already turned a malformed id into the
same 404 it uses for a missing one; the 500 only exists because Postgres rejects the string as a
`uuid` parameter before a row can fail to match. This is the second time the Phase 9 lesson has
been paid for: the assertion has to be **"the store was never asked"**, via `findByIdCalls`, not
the status. All six new specs failed on that counter (received `1`, expected `0`), and the three
route specs name their route. A reviewer reading only the status would have concluded the defect
did not exist.

**2. "is required" is the wrong sentence for a value that arrived.**
The first instinct was to reuse `INVALID_EMAIL_FIELD` exactly, because that is the register
path's existing field error and the task named it. But its message is `"is required"`, and
`not-an-email` is present — the response would have been a fresh lie in a field the caller can
see. The envelope, the `VALIDATION` code and the `email` key are reused; the sentence is
`"is not a valid email"` in a sibling constant. Recorded here so the divergence is a decision
rather than a drift.

**3. Deleting dead code is not a red/green cycle, and the test total falls.**
There is no behaviour to watch fail: the helper had no caller, `EVENT_PAST` was never
constructed, `notImplemented()` was never imported. `dc9bf6e` is therefore a `refactor:` with
grep + `tsc` + suite as its evidence, not a red commit pretending to be one. It removes 23 specs
(`390 → 367` tests, `29 → 28` files). That reduction is coverage of code that could not run in
production; the live rules stay pinned in `bookingValidation.test.ts` (whole number, ten-ticket
cap) and `bookingRoutes.test.ts` (`400 TICKET_LIMIT` at 11, `400 TICKET_INVALID_COUNT` at 0,
`409 EVENT_NOT_BOOKABLE` when no seat could be taken), with availability owned by the SQL
statement.

**4. The login control needed its own address.**
The route spec for register's new 400 and the login control share one fake user table. In the
red state the register spec creates the account it is asserting must not exist, so pinning login
with the same `not-an-email` would have signed in and returned `200` — the control would have
failed for the fixture's reason, not the behaviour's. The login control uses
`login-not-an-email` and keeps its meaning in both states.

**5. Nothing here is deployed.**
The task forbids `wrangler deploy`, so the live Worker still answers the old way: `500` on a
malformed id write and `201` for `not-an-email`. The defects were recorded live during the
documentation pass; this phase proves the fixed behaviour against the fakes and the route specs,
and the next deploy is what makes the README's Known-gaps rows false in production. Said plainly
so nobody reads "closed" as "live".

## Decisions

- **One refusal code per endpoint survives.** The write routes reuse `NOT_FOUND`; the bookings
  routes keep `EVENT_NOT_BOOKABLE` / `NOT_CANCELLABLE` for a malformed id. Spelling the event
  routes' refusal as the bookings' 409 would have bought uniformity at the price of an existence
  oracle, which is what D32 and Phase 6 rejected.
- **The uuid shape is refused in the service, not the router.** Same layer as the GET fix: the
  domain answer belongs where the domain lives, and a route-level regex would have to be repeated
  on four handlers.
- **Email format is register-only.** Login's single `401` is a security property (no account
  oracle, one failure shape), not an oversight; a format 400 there would distinguish strings the
  endpoint is built not to distinguish.
- **The rule is deliberately loose.** No whitespace, one `@`, a dot in the domain. Stricter
  patterns reject real addresses, and the address is the account's only identifier; the test
  includes a `+tag@multi.label.domain` case to keep it that way.
- **Validate before hashing.** The guard sits ahead of `hashPassword`, so a malformed
  registration no longer spends a 100k-iteration PBKDF2 on an address that cannot be stored
  usefully.
- **Dead code is deleted, not deprecated.** A second implementation of the ticket rules with no
  caller is a maintenance liability and a false impression of coverage; the commit states the
  test-count cost rather than hiding it.

## Verification

```
cd apps/api && npx vitest run                → 367 passed (28 files)
npm test -w @gatepass/web                    → 258 passed (25 files)
                                              625 total across 53 files
npx tsc -p apps/api/tsconfig.json --noEmit   → clean
npx tsc -p apps/web/tsconfig.json --noEmit   → clean
```

The arithmetic is checkable: the 633 entering tests plus 15 new specs (6 for the malformed id,
9 for the email rule and its two controls) minus the 23 specs of the deleted helper is 625.

The red runs, quoted from the terminal:

```
# Defect 1 — the three write routes and the three service paths
AssertionError: expected 1 to be +0 // Object.is equality
  expect(events.findByIdCalls).toBe(0)
Tests  6 failed | 106 passed (112)

# Defect 2 — register
AssertionError: expected 201 to be 400 // Object.is equality
AssertionError: promise resolved "{ …(2) }" instead of rejecting
Tests  7 failed | 25 passed (32)
```

Not verified in this phase: a live request against the deployed Worker (forbidden deploy; the
mutation routes need a token and registering on the production database to prove a defect was
not worth the side effect), and the browser suite beyond the committed web specs. The lead's
TEST-REPORT carries those if they are run.
