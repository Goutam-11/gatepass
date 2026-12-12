# Phase 6 — Bookings

**Objective:** book seats, cancel them, list a customer's tickets, and stop an event delete from erasing them — every write that moves inventory is one statement.

## Implemented

24 commits in `3727713..HEAD`: seven behaviour cycles, the verifier's price-ceiling fix, a refusal-error cleanup, and the collection.

| Behaviour | Red | Green | Refactor |
| --- | --- | --- | --- |
| Booking request + shared page reader | `b230973` | `d76af03` | `12b1262` |
| `bookSeats` as one CTE | `a7c892c` | `b9aab7b` | `9b323dd` |
| `cancelBooking` as one CTE | `3ccfaa0` | `e8dcac2` | `639451b` |
| `GET /api/bookings/me` | `1f94616` | `f6d6a4e` | `0c76c6f` |
| Event delete rule | `d1dc6c6` | `65e7ef0` | `413c47e` |
| HTTP routes | `81a127e` | `ee27368` | `98da0f9` |
| Per-user book limiter | — | `a9c1311` | `2b3646d` |

| Verifier fix | Red | Green | Refactor |
| --- | --- | --- | --- |
| Price ceiling derived from int4 | `595d167` | `4d109b7` | — |

| Race fix (same day) | Red | Green | Refactor |
| --- | --- | --- | --- |
| `RESTRICT` key + refusal translation | `2cd0b66` | `97f741f` | `bccf1f1` |
| Prisma's required-relation code accepted (still a 500) | `afe80cd` | `28f89dd` | — |
| `restrict_violation` code accepted (the working fix) | `9e4db82` | `f504880` | — |

The limiter cycle is two commits, not three: its three tests and its wiring landed together in `a9c1311`, so there is no separate red commit. The delete cycle is three commits, though its red commit notes that one of its four cases was a guard rather than a failing test. `4a3fccd` is a behaviour-preserving refactor after the price fix: the shared `DomainError` singletons became per-throw factories so a Worker log points at the failing request. The collection is `4bdb756`.

Files: `src/bookings/{types,validation,booking.sql,repository,service,routes}.ts`, `src/lib/{pagination,actor,uuid}.ts`, the events module's delete change (`events/repository.ts`, `events/service.ts`), and the app wiring. Tests: `tests/unit/booking{Validation,Repository,Service,Routes}.test.ts` and `tests/support/stubBookings.ts`.

What the endpoints do:

- `POST /api/events/:id/book { tickets }` — auth, any role. One statement: `WITH picked AS (UPDATE events SET seats_available = seats_available - $t WHERE id = $id AND starts_at > $now AND seats_available >= $t RETURNING id, code, price_paise)` feeding `INSERT INTO bookings … SELECT …, price_paise * $t, 'confirmed', $now`. Empty result → `409 EVENT_NOT_BOOKABLE`; `400 TICKET_INVALID_COUNT` for a nonsense count and `400 TICKET_LIMIT` above ten; `401`; `429` after 20 attempts per user per minute.
- `POST /api/bookings/:id/cancel` — auth, owner only. One statement with `status = 'confirmed'`, `user_id` and `EXISTS (events.starts_at > now)` inside the predicate, plus the seat restore in the same statement. No row → `409 NOT_CANCELLABLE` for all four causes (already cancelled, started, not yours, unknown) — deliberately not `403`.
- `GET /api/bookings/me` — auth; `{ data, meta }`, newest first (`bookedAt desc, id asc`), each booking carrying `event { code, name, venue, startsAt, imageUrl }` from one include.
- `DELETE /api/events/:id` — now `409 EVENT_HAS_BOOKINGS` when any booking, cancelled or confirmed, references the event. The check rides inside the delete (`bookings: { none: {} }`), so a booking created in between still stops it.

## Issues

**1. The booking total overflowed `int4` — a 500 on a legal purchase.**
`qa` found it live. Phase 5 bounded `price_paise` at int4 max, but `bookings.total_paise` is also `INTEGER`, so two tickets of a maximum-priced event made Postgres raise *after* the seats had been taken. Fixed test-first by deriving the ceiling from the schema: `MAX_PRICE_PAISE = floor(2147483647 / 10) = 214748364`, because one request may take ten tickets. `2147483647` now answers `400` naming `pricePaise`; `214748364` books two tickets for `429496728`. Verified live on the graded deployment.

**2. A narrow delete-vs-book race remains, and is documented rather than hidden.**
`deleteMany({ where: { id, bookings: { none: {} } } })` evaluates `NOT EXISTS` against the statement's snapshot. A booking committed after that snapshot but before the delete takes its row lock would be invisible, and the then-existing `ON DELETE CASCADE` foreign key would remove it.

**Resolved the same day, at the schema.** Neon DNS worked again, so `prisma migrate deploy` applied `20261212091500_bookings_restrict` (ledger written by the CLI, not by hand): `bookings_event_id_fkey` is now `ON DELETE RESTRICT`. The relationship filter left the delete entirely — a plain `deleteMany({ where: { id } })` is refused by the constraint, which sees every committed booking, including one that committed inside the window the snapshot could not. Two things went wrong on the way and are worth the ink:

- **The refusal arrives as a 500 unless every code is accepted.** `isRefusedDelete` matches `23001`, `23503`, `P2003`, `P2014`. Two guesses (adding `P2014`, then `P2003` alone) still produced a 500. The 500 handler now logs the driver's structural `code` and `meta` permanently — and on the first request it showed the truth: **`23001`, `restrict_violation`**. Postgres raises `restrict_violation` for `ON DELETE RESTRICT`; the documented `23503`, `foreign_key_violation`, is what `NO ACTION` raises. That distinction is now in `AGENTS.md`'s platform ceilings.
- **The fix is provable three ways.** A raw `DELETE` of a booked event is refused by the constraint with both rows intact (`confdeltype = r`); the API answers `409 EVENT_HAS_BOOKINGS`; and a harness fired a booking and a delete at the same event six times — three times the booking won with the delete refused and both rows surviving, three times the delete won before the booking with no orphan, **zero lost bookings** in either ordering.

**3. The test double leaked between cases.**
The routes cycle monkey-patched the fake event repository's `remove`, and the override survived into an unrelated delete test. Replaced with a `blockedByBookings` lever reset in `beforeEach`; the commit message says so.

**4. Neon returns timestamps as text.**
Raw CTE rows arrive with `booked_at` as a string, so `toBookingRecord` normalises once. The live response was `2026-12-12T08:32:58.311Z`, a second before the request. Worth a sentence because it is the class of thing that silently shifts times by hours.

**5. Raw uuids would have been a 500.**
A path parameter that is not a uuid makes the driver raise instead of matching nothing, so `lib/uuid.ts` and `uuidOr` turn `not-a-uuid` into the same `409` the domain already uses. Proven by test and live.

## Decisions

- **An event with any booking cannot be deleted** (D31, referenced from §3.3): bookings are a customer's record and a cascade would erase it. The `RESTRICT` foreign key is the guarantee — the constraint sees committed state that a statement snapshot cannot — and the adapter translates the refusal; the application no longer tries to pre-check it.
- **One refusal code per endpoint, no confirmation of existence.** Booking answers `EVENT_NOT_BOOKABLE` for missing, started and full alike; cancellation answers `NOT_CANCELLABLE` for already-cancelled, started, not-yours and unknown alike.
- **The price is snapshotted inside the statement**, so a later `PUT` cannot rewrite what was paid. Verified live: the total stayed `246800` after an organizer raised the price to `999999`.
- **Availability is not pre-checked.** It lives in the same statement that takes the seats, because a read before the write is a race with a nicer error message.
- **The booking budget is per user, not per address** (20/60 s), mounted after authentication so anonymous traffic spends nothing, and charged per attempt so a refused attempt costs no query.
- **`/api/bookings/me` uses the same `{ data, meta }` envelope** and the shared page reader as the event lists (D28), rather than inventing a second pagination dialect.
- **The price ceiling is derived from the schema** (Issues 1), not chosen as a business cap: the largest legal ten-ticket purchase must still fit `INTEGER`.

## Verification

Local:

```
cd apps/api && npx vitest run          → 318 passed (26 files)
npx tsc -p apps/api/tsconfig.json --noEmit → clean
```

Deploy of the graded version:

```
→ 0847e2d7-7e0d-4b9f-a0e2-03e9c3d11204
```

Live curl matrix, 30 of 30: eight parallel bookings for a one-seat event produced exactly one `201` and seven `409`, with `seatsAvailable` exactly `0` and exactly one booking row; double-cancel answered `200` then `409` with the seat restored exactly once; a stranger's cancel answered `409`, not `403`; a full house and an unknown event both `409`; a malformed uuid `409`, not `500`; the `400`s and `401`s; a booked-event delete `409 EVENT_HAS_BOOKINGS` with the event still listed.

Independent verifier (`qa`) against deployment `815d86b6`: 24 concurrent books across two users against a 2-seat event granted exactly two, left seats at `0/2`, and the rows matched; book 2 → cancel → re-book 2 → cancel returned to 5 each time; timestamps were ISO-UTC and within a second of `date -u`; the price snapshot held; the limiter allowed 20 attempts and tripped on the 21st with `Retry-After: 60`; the int4 `500` above was found here and has since been fixed; the final sweep held `0 ≤ available ≤ total` on every fixture.

Bruno against production, from inside `gatepass-api/`:

```
npm_config_cache="$PWD/../.npm-cache" npx --yes @usebruno/cli@4.4.0 run --env Production
→ Status ✓ PASS · Requests 68 (68 passed) · Tests 193/193 · 79 s
```

The live catalogue holds **15 upcoming events**, all fixtures: 4 from Phase 5, 7 from the verifier's run, 3 from the curl probes, and 1 from the collection. A booked event cannot be deleted, so they accumulate; the D19 seed in Phase 9 is the remedy, and Phase 7 screenshots need it first. This is the rule working, not a clean catalogue.

## Next

**Phase 7 — SPA core.** Router, auth shell, dashboard, URL-synced filters and the booking modal. The UI needs the seed first: 15 ad-hoc fixtures are not a demo catalogue.

Open items carried forward:

- **The SPA's booking flow** reads `409 EVENT_NOT_BOOKABLE` as "sold out or closed" and re-renders inline (§7.2); it never needs to know why.

Closed in this phase: the delete-vs-book race, by the `RESTRICT` key and the `23001` translation (Issues 2, and §"Platform ceilings" in `AGENTS.md`).
- **D19 seed** (one admin, one organizer, six events) to replace the fixtures and give Phase 7 something to render.
- **Integration tests in CI**: the `test` branch exists and is empty by design; the parallel-booking race is the first spec that belongs there.
- **Neon password rotation** is still deferred by the owner.
- **Phase 9 deliverables**: README, screenshots, `prompts/`, test report.
