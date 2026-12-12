# Data model

The database is four tables, three enums and a set of constraints that the application
cannot express on its own. The definition is `apps/api/prisma/schema.prisma`; the applied
history is the SQL under `apps/api/prisma/migrations/`. Everything below is read from
those two sources, with the physical name (the one a `psql` session or a raw statement
uses) beside the Prisma name.

Related: [ARCHITECTURE.md](ARCHITECTURE.md) for the request path and the single-statement
booking write, [API.md](API.md) for the wire shapes, [OPERATIONS.md](OPERATIONS.md) for
migrations and the deploy sequence.

## 1. Where the model lives

| File | Role |
| --- | --- |
| `apps/api/prisma/schema.prisma` | The single source of truth: models, enums, indexes, relations. |
| `apps/api/prisma/migrations/20261211124000_init/migration.sql` | Creates the three enums, `users`, `events`, `bookings`, their indexes, the three foreign keys, and the three CHECK constraints. |
| `apps/api/prisma/migrations/20261211134909_rate_limit_windows/migration.sql` | Adds `rate_limit_windows`. |
| `apps/api/prisma/migrations/20261212091500_bookings_restrict/migration.sql` | Replaces `bookings_event_id_fkey`'s `ON DELETE CASCADE` with `ON DELETE RESTRICT` (D31). |
| `apps/api/prisma/migrations/20261212171612_add_event_city/migration.sql` | Adds `events.city` nullable, backfills it from the venue, sets `NOT NULL`, adds `(city, starts_at)` (D33). |
| `apps/api/prisma/migrations/migration_lock.toml` | Provider lock (`postgresql`). |
| `apps/api/src/generated/prisma/` | The generated Prisma client. **Gitignored.** |

Prisma 7 removed `url` from the `datasource` block, so the schema names only the
provider. The runtime connection comes from the driver adapter (`@prisma/adapter-neon`,
`PrismaNeonHttp`, `apps/api/src/db/client.ts`); migrations read `DIRECT_URL` (falling
back to `DATABASE_URL`) from `prisma.config.ts`. Models are camelCase and map to
`snake_case` tables and columns, which is what keeps the raw booking statements
readable (phase 3).

The generated client is not committed:

```
# .gitignore
apps/api/src/generated/
```

`npm run postinstall` (`prisma generate`) rebuilds it after an install, and
`npx prisma generate` rebuilds it after a schema change. It must not be edited by hand;
the generator is configured in `schema.prisma` as

```prisma
generator client {
  provider = "prisma-client"
  output   = "../src/generated/prisma"
  runtime  = "workerd"
}
```

`runtime = "workerd"` is mandatory: without it the client compiles its query-compiler
WASM at runtime and `workerd` rejects it (`Wasm code generation disallowed by embedder`,
PLAN §2).

## 2. Enums

| Prisma enum | Postgres type | Values (in order) | Used by |
| --- | --- | --- | --- |
| `Role` | `role` | `USER`, `ORGANIZER`, `ADMIN` | `users.role`; schema default `USER` (D9) |
| `Category` | `category` | `concert`, `conference`, `sports`, `theatre`, `other` | `events.category` (D16) |
| `BookingStatus` | `booking_status` | `confirmed`, `cancelled` | `bookings.status`; schema default `confirmed` (D17) |

Each enum is mapped with `@@map`, so the type names are lower-case while the values keep
their case. The values are the wire values: the API validates `category` against exactly
this list (`events/validation.ts`, `CATEGORIES`) and never translates.

## 3. Tables

### 3.1 `users`

| Column | Model field | Type | Null | Default | Key |
| --- | --- | --- | --- | --- | --- |
| `id` | `id` | `uuid` | no | — (Prisma `uuid()` is generated client-side) | primary key `users_pkey` |
| `email` | `email` | `text` | no | — | unique `users_email_key` |
| `password_hash` | `passwordHash` | `text` | no | — | |
| `role` | `role` | `role` enum | no | `'USER'` | |
| `created_at` | `createdAt` | `timestamptz(3)` | no | `CURRENT_TIMESTAMP` | |

Indexes and constraints:

- `users_pkey` — `PRIMARY KEY (id)`.
- `users_email_key` — `UNIQUE (email)`.
- No other index; the table is only read by primary key and by the unique email.

`email` is stored normalised (`trim().toLowerCase()` in `auth/credentials.ts`) before both
the lookup and the insert, so the unique index compares canonical values. `password_hash`
holds a self-describing PBKDF2 record, `pbkdf2$sha256$<iterations>$<salt>$<hash>`
(`lib/password.ts`), not a bare digest.

### 3.2 `events`

| Column | Model field | Type | Null | Default | Key |
| --- | --- | --- | --- | --- | --- |
| `id` | `id` | `uuid` | no | — (client-side `uuid()`) | primary key `events_pkey` |
| `code` | `code` | `text` | no | — | unique `events_code_key` |
| `name` | `name` | `text` | no | — | |
| `venue` | `venue` | `text` | no | — | |
| `city` | `city` | `varchar(80)` | no | — | indexed with `starts_at` (D33) |
| `category` | `category` | `category` enum | no | — | indexed with `starts_at` |
| `starts_at` | `startsAt` | `timestamptz(3)` | no | — | indexed (alone, and in two composites) |
| `price_paise` | `pricePaise` | `integer` | no | — | |
| `currency` | `currency` | `char(3)` | no | `'INR'` | |
| `image_url` | `imageUrl` | `text` | yes | `NULL` | |
| `seats_total` | `seatsTotal` | `integer` | no | — | |
| `seats_available` | `seatsAvailable` | `integer` | no | — | |
| `organizer_id` | `organizerId` | `uuid` | no | — | FK `events_organizer_id_fkey` → `users(id)` |
| `created_at` | `createdAt` | `timestamptz(3)` | no | `CURRENT_TIMESTAMP` | |
| `updated_at` | `updatedAt` | `timestamptz(3)` | no | — (Prisma `@updatedAt` is client-side) | |

Indexes and constraints:

- `events_pkey` — `PRIMARY KEY (id)`.
- `events_code_key` — `UNIQUE (code)`.
- `events_starts_at_idx` — `(starts_at)`.
- `events_category_starts_at_idx` — `(category, starts_at)`.
- `events_city_starts_at_idx` — `(city, starts_at)`.
- `events_organizer_id_idx` — `(organizer_id)`.
- `events_organizer_id_fkey` — foreign key to `users(id)`, `ON DELETE RESTRICT`,
  `ON UPDATE CASCADE`.
- CHECK constraints `events_seats_sane` and `events_price_sane` (§4).

`seats_available` is a stored counter, not `COUNT(bookings)`: the booking guard is a
conditional `UPDATE … WHERE seats_available >= n`, which needs one row to lock, and a
count would be a read-then-write race (D13, [ARCHITECTURE.md](ARCHITECTURE.md) §7).

### 3.3 `bookings`

| Column | Model field | Type | Null | Default | Key |
| --- | --- | --- | --- | --- | --- |
| `id` | `id` | `uuid` | no | — (client-side `uuid()`; the booking CTE uses `gen_random_uuid()`) | primary key `bookings_pkey` |
| `event_id` | `eventId` | `uuid` | no | — | FK `bookings_event_id_fkey` → `events(id)` |
| `user_id` | `userId` | `uuid` | no | — | FK `bookings_user_id_fkey` → `users(id)` |
| `tickets` | `tickets` | `integer` | no | — | CHECK ≥ 1 |
| `total_paise` | `totalPaise` | `integer` | no | — | |
| `status` | `status` | `booking_status` enum | no | `'confirmed'` | |
| `booked_at` | `bookedAt` | `timestamptz(3)` | no | `CURRENT_TIMESTAMP` | indexed with `user_id` |
| `cancelled_at` | `cancelledAt` | `timestamptz(3)` | yes | `NULL` | |

Indexes and constraints:

- `bookings_pkey` — `PRIMARY KEY (id)`.
- `bookings_user_id_booked_at_idx` — `(user_id, booked_at)`.
- `bookings_event_id_idx` — `(event_id)`.
- `bookings_event_id_fkey` — foreign key to `events(id)`, `ON DELETE RESTRICT`,
  `ON UPDATE CASCADE`.
- `bookings_user_id_fkey` — foreign key to `users(id)`, `ON DELETE RESTRICT`,
  `ON UPDATE CASCADE`.
- CHECK constraint `bookings_tickets_sane` (§4).

A cancelled booking is kept: `status = 'cancelled'` and `cancelled_at` set, the row never
deleted. That is why an event with any booking cannot be deleted (D31).

### 3.4 `rate_limit_windows`

| Column | Model field | Type | Null | Default | Key |
| --- | --- | --- | --- | --- | --- |
| `bucket` | `bucket` | `text` | no | — | composite primary key `rate_limit_windows_pkey` |
| `window_start` | `windowStart` | `timestamptz(3)` | no | — | composite primary key, plus its own index |
| `hits` | `hits` | `integer` | no | `0` | |

Indexes and constraints:

- `rate_limit_windows_pkey` — `PRIMARY KEY (bucket, window_start)`.
- `rate_limit_windows_window_start_idx` — `(window_start)`.

The table has no foreign keys and no relation to the domain tables. §7 covers how rows
are written.

## 4. Constraints Prisma cannot express

Three CHECK constraints are added by the initial migration, after the tables:

```sql
ALTER TABLE "events" ADD CONSTRAINT "events_seats_sane"
  CHECK ("seats_available" >= 0 AND "seats_available" <= "seats_total");
ALTER TABLE "events" ADD CONSTRAINT "events_price_sane"
  CHECK ("price_paise" >= 0);
ALTER TABLE "bookings" ADD CONSTRAINT "bookings_tickets_sane"
  CHECK (tickets >= 1);
```

| Constraint | Table | Test |
| --- | --- | --- |
| `events_seats_sane` | `events` | `0 <= seats_available <= seats_total` |
| `events_price_sane` | `events` | `price_paise >= 0` |
| `bookings_tickets_sane` | `bookings` | `tickets >= 1` |

The database refuses to represent an oversell even if a future code path forgets the
rule. Phase 3 proved the guard bites by attempting the oversell a careless implementation
would allow and reading `SQLSTATE 23514`.

There is deliberately no CHECK for: `seats_total >= 1` (enforced at the API boundary,
`requiredSeatCount` in `events/validation.ts`), `total_paise = price_paise * tickets`
(snapshotted by the write, never recomputed), or `(status = 'cancelled') =
(cancelled_at IS NOT NULL)` (maintained by the cancel statement; the pairing is a
convention of the one write path, not a database rule).

## 5. Relations and delete behaviour

Verified in the schema and the migrations — not assumed:

| Relation | Foreign key | `ON DELETE` | `ON UPDATE` | Declared in |
| --- | --- | --- | --- | --- |
| `events.organizer_id` → `users.id` | `events_organizer_id_fkey` | **RESTRICT** | CASCADE | `schema.prisma` (`organizer User @relation("organizer", …)`, default Restrict) and `20261211124000_init` |
| `bookings.event_id` → `events.id` | `bookings_event_id_fkey` | **RESTRICT** | CASCADE | `schema.prisma` (`onDelete: Restrict`) and `20261212091500_bookings_restrict` |
| `bookings.user_id` → `users.id` | `bookings_user_id_fkey` | **RESTRICT** | CASCADE | `schema.prisma` (default Restrict) and `20261211124000_init` |

The middle row changed. The initial migration created it as `ON DELETE CASCADE`; the
later migration drops and re-adds it:

```sql
ALTER TABLE "bookings" DROP CONSTRAINT "bookings_event_id_fkey";

ALTER TABLE "bookings" ADD CONSTRAINT "bookings_event_id_fkey"
  FOREIGN KEY ("event_id") REFERENCES "events"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
```

Consequences, in order of likelihood:

- **Deleting a booked event is refused by Postgres**, not by an application pre-check.
  `events/repository.ts` issues `deleteMany({ where: { id } })`; a refusal matches
  `23001` (`restrict_violation`), `23503`, `P2003` or `P2014` and becomes
  `409 EVENT_HAS_BOOKINGS`. The constraint sees committed rows, including a booking
  committed between the API's ownership read and the delete, which a statement snapshot
  would not (D31, phase 6).
- **Deleting a user who owns an event, or has a booking, is refused.** No such endpoint
  exists, and the seed never deletes users; the RESTRICT keys make the rule structural if
  one is ever added.
- **Deleting an event with no bookings succeeds**, and cancelling a booking does not
  release the event: `RESTRICT` looks at rows, not status.

`ON UPDATE CASCADE` is Prisma's default for these relations and is inert in practice:
ids are generated once and never rewritten.

## 6. The ownership rule (D11)

`events.organizer_id` is the ownership key: `NOT NULL`, a foreign key to `users(id)`,
indexed by `events_organizer_id_idx`, and set at creation from the verified `Actor`
(`events/service.ts` passes `organizerId: actor.id`), never from the request body.

| Rule | Where it is enforced |
| --- | --- |
| Publishing requires `ORGANIZER` or `ADMIN` | `requireRole("ORGANIZER", "ADMIN")` on `POST /api/events` (`events/routes.ts`) |
| Mutating an event requires the owner or a platform `ADMIN` | `requireMutableEvent` in `events/service.ts`: load by id (`404 NOT_FOUND`), then `actor.role !== "ADMIN" && event.organizerId !== actor.id` → `403 FORBIDDEN` |
| Ownership is settled before the body is read | `requireMutableEvent` runs first in `update`, `remove` and `addSeats` |
| A `PUT` cannot transfer ownership | `EventPatch` (`events/types.ts`) has no `organizerId`, and `assertEventUpdate` copies only the fields it knows |
| A stranger cannot cancel someone else's booking | `user_id = ${userId}::uuid` inside the cancel statement, answered with the same `409` as every other cause |
| Public reads are not ownership-filtered | `GET /api/events`, `/api/events/search`, `GET /api/events/:id` |
| The console lists the caller's events; an `ADMIN` lists the whole catalogue | `GET /api/events/mine` (`events/service.ts`); the ADMIN path adds `organizerEmail` |

The database cannot express this rule: it has no caller identity, so the foreign key
guarantees only that the organizer row exists. Ownership is a service rule (D11), pinned
at both layers (`tests/unit/eventRoutes.test.ts` asserts `403 FORBIDDEN` on update,
add-seats and delete from a non-owner; `eventService.test.ts` covers the same decision
at the service). The brief's event writes are admin-only; the shipped rule is ownership.
That deviation and its reason are stated in [HANDOFF.md](HANDOFF.md) and the README
rather than smoothed over.

## 7. The rate-limit counter

Rows are written by `lib/rateLimitCounter.ts` as one statement (quoted as it appears in
the template literal):

```sql
        INSERT INTO rate_limit_windows (bucket, window_start, hits)
        VALUES (${bucket}, ${windowStart}, 1)
        ON CONFLICT (bucket, window_start)
        DO UPDATE SET hits = rate_limit_windows.hits + 1
        RETURNING hits
```

- `bucket` is `${scope}:${key}` (`lib/postgresRateLimiter.ts`), so the three budgets never
  spend each other's: `register:<ip>`, `login:<ip>`, `book:<user-id>`.
- `window_start` is `floor(now / 60 000) * 60 000` — a fixed 60-second window aligned to
  the minute, not a sliding one.
- The composite primary key is what makes the upsert atomic: two concurrent requests
  cannot both read "under the limit", because the increment and the read are the same
  statement. The returned `hits` is compared with the limit (`hits <= limit`), so the
  first request of a window opens it at 1.
- The adapter fails open: if the counter is unreachable the request is allowed and a line
  is logged (`postgresRateLimiter.ts`, `rateLimit.ts`). A database hiccup must not lock
  everyone out of logging in.
- Privacy: the bucket holds an IP for `register`/`login` and a user id for `book`. No IP
  is ever written to a domain table.

The table grows by one row per bucket per minute of activity. Nothing in the repository
prunes it — there is no cleanup job, and `window_start` is indexed for the query a future
pruner would use. That is an operational note, not a current failure; see
[OPERATIONS.md](OPERATIONS.md).

## 8. The migration ledger

`_prisma_migrations` is Prisma's own bookkeeping table. It is **not** in
`schema.prisma` and must not be modelled there; `prisma migrate deploy` creates and
maintains it.

The rule the project learned the hard way (phase 3): applying a migration's SQL outside
the CLI leaves no ledger row, so `prisma migrate status` reports the change as pending
against a database that already has the tables, and the next `deploy` fails on
`CREATE TABLE`. The recovery is to write the row by hand with the real checksum (the
SHA-256 of the migration file) and the applied-step count, then confirm that
`prisma migrate status` recomputes the checksum and answers "Database schema is up to
date!" — the only verification of that shortcut worth having. The ordinary path is the
CLI, which writes the row itself ([OPERATIONS.md](OPERATIONS.md)).

## 9. Seat accounting invariants

`seats_total` is the venue's capacity; `seats_available` is what is left. The invariants,
and the code that maintains each:

| Invariant | Maintained by | File |
| --- | --- | --- |
| `seats_total >= 1` on create | boundary validation, `requiredSeatCount` | `events/validation.ts` |
| `seats_available = seats_total` on insert | the create write sets both from `seatsTotal` | `events/repository.ts` |
| `0 <= seats_available <= seats_total` always | CHECK `events_seats_sane` | `20261211124000_init` |
| Booking: `available' = available - t` only if `available >= t` and `starts_at > now` | the conditional `UPDATE … RETURNING` | `bookings/booking.sql.ts` |
| Cancel: `available' = available + t`, at most once, only before the start | the `status = 'confirmed'` and `starts_at > now` predicates | `bookings/booking.sql.ts` |
| Add seats: `total' = total + n` and `available' = available + n` in one row write | two increments in one `UPDATE` | `events/repository.ts` |
| `1 <= tickets <= 10` per request; `tickets >= 1` in the row | validation plus CHECK `bookings_tickets_sane` | `bookings/validation.ts`, `lib/tickets.ts`, migration |
| `total_paise = price_paise * tickets` at booking time, frozen thereafter | the booking CTE's `picked.price_paise * ${tickets}` | `bookings/booking.sql.ts` |

The balance invariant follows: for every event,
`seats_total = seats_available + Σ(tickets of confirmed bookings)`. It holds because
exactly three statements write the counter — `bookSeats`, `cancelBooking` and `addSeats`
(PLAN §3.3) — and it is **not** declaratively enforced: there is no trigger and no
generated column, so a new statement that moved seats would break it. Any diff touching
seat arithmetic outside those three is a review failure.

Two limits are worth naming. There is no cumulative cap on `seats_total`; the per-request
cap is 10 000 (`MAX_SEATS_PER_REQUEST`), and a long enough sequence of add-seats requests
would eventually overflow `integer` and surface as a driver error (a 500). And
`seats_available` is not derived from bookings, so a manual `UPDATE` that kept it inside
`[0, seats_total]` would pass the CHECK and still break the balance.

## 10. Money and time

- **Money is integer paise** (D14). `events.price_paise` and `bookings.total_paise` are
  `integer`; there is no floating point anywhere. `currency` is `char(3)` defaulting to
  `'INR'`, and the wire carries both the amount and the code.
- **The price ceiling is derived, not chosen.** `bookings.total_paise` is `integer`, and
  one request may take ten tickets, so `MAX_PRICE_PAISE = floor(2147483647 / 10) =
  214748364` (`events/validation.ts`). A larger price would let a legal purchase
  overflow inside Postgres after the seats had been taken — the phase 6 bug.
- **Time is `timestamptz(3)` in UTC** (D15). Prisma reads and writes `Date`; JSON carries
  ISO-8601; the UI renders `Asia/Kolkata`. The `(3)` is explicit in the schema, so every
  timestamp column is millisecond precision and a value round-trips between database, API
  and UI without a precision mismatch.
- **`updated_at` is written by the client.** `@updatedAt` is a Prisma feature, not a
  database default, so raw SQL that updates an event must supply it — the seed does
  exactly that (`scripts/seed.mjs`).

## 11. The city column (D33)

`events.city` is `varchar(80) NOT NULL`, indexed with `starts_at`. It exists so the public
list can filter by city server-side; a client-side derivation would advertise cities the
API cannot serve.

The derivation and the migration are described in [ARCHITECTURE.md](ARCHITECTURE.md)
§11. For the model, the facts that matter:

- The column is `NOT NULL` with no default: every row has a city because create and
  update always compute one (caller-supplied, or `deriveCity(venue)`).
- The backfill ran in three steps — add nullable, `UPDATE` from the venue, `SET NOT NULL`
  — so the migration could run on a table that already held rows.
- `(city, starts_at)` is declared for the city filter composed with the catalog's
  `starts_at > now()` range and `ORDER BY starts_at`. The filter itself is a
  case-insensitive exact match (`ILIKE` under Prisma's `mode: "insensitive"`), so the index
  is the intended access path; no `EXPLAIN` output for it is recorded in the repository.
- The seed states each event's city explicitly because the heuristic cannot distinguish a
  suburb from a city (`Jaipur Convention Centre, Sitapura` derives `Sitapura`).

## 12. Index rationale

| Index | Serves |
| --- | --- |
| `users_email_key` | login and the duplicate-email check; uniqueness is the rule, the index is the lookup |
| `events_code_key` | the globally unique event code (D12); a case-only duplicate is normalised before insert, so it loses to a `409`, not a driver error |
| `events_starts_at_idx` | the upcoming catalogue's `ORDER BY starts_at` and `starts_at > now()` |
| `events_category_starts_at_idx` | `?category=` composed with the same range and order |
| `events_city_starts_at_idx` | the `?city=` dimension composed with the same range and order; the predicate is `ILIKE`, so the plan is not recorded |
| `events_organizer_id_idx` | `/api/events/mine` and the ownership read on every mutate |
| `bookings_user_id_booked_at_idx` | `GET /api/bookings/me` — `WHERE user_id` and `ORDER BY booked_at DESC, id ASC` |
| `bookings_event_id_idx` | the `RESTRICT` check on delete and the future per-event reads; without it a delete would scan `bookings` |
| `rate_limit_windows_window_start_idx` | the `window_start` predicate a cleanup job would use; the upsert itself is served by the primary key |
| `rate_limit_windows_pkey` | the `ON CONFLICT (bucket, window_start)` target and the per-window lookup |

## 13. Why each non-obvious constraint

**`users.email` is UNIQUE.** Email is the login identifier (`auth/repository.ts`
`findByEmail`), so two rows for one address would make a login ambiguous. The API
normalises the address before insert and translates the unique violation to
`409 EMAIL_TAKEN`, so the client gets a rule, not a driver error.

**`events.code` is UNIQUE and global.** The code is the human handle for an event —
"printed on tickets, spoken on the phone" (`lib/eventCode.ts`) — and D12 fixes it as
globally unique. Normalisation (`trim → uppercase`, `^[A-Z0-9-]{4,32}$`) happens before
the insert so a case-only duplicate is a `409`, not a `23505` the client cannot
interpret.

**`events_seats_sane` exists in SQL, not only in code.** The conditional `UPDATE` is the
first line of defence; the CHECK is the second. Without it, a future code path — a
migration, a script, a new endpoint — could write a negative or over-sold counter and the
database would accept it.

**`events_price_sane` rejects negative prices.** A negative paise amount would make
`total_paise = price * tickets` negative, turning a booking into a credit.

**`bookings_tickets_sane` rejects zero and negative tickets.** A zero-ticket booking would
be a confirmed row that holds no seat and still counts as a booking in
`GET /api/bookings/me`.

**`bookings_event_id_fkey` is RESTRICT, not CASCADE.** A booking is the customer's record
of a purchase; a cascade would let an organizer delete their own sold history. RESTRICT
also closes the delete-versus-book race that a snapshot-based pre-check could not: the
constraint sees committed rows (D31). The trade-off is deliberate: the demo catalogue is
replaced by `npm run seed:reset`, not by deleting events.

**`events_organizer_id_fkey` and `bookings_user_id_fkey` are RESTRICT.** Deleting a user
would otherwise orphan or erase events and purchases. There is no user-delete endpoint;
the constraint keeps the door closed if one is added without a policy.

**`city` is `NOT NULL` and indexed with `starts_at`.** The filter must be exact and
composable with the catalog's upcoming range; nullable would give two spellings of "no
city" (null and `''`) and a filter that silently drops rows (D33).

**`rate_limit_windows` has a composite primary key.** The key is the unit of counting:
one row per bucket per window, which is what makes the `ON CONFLICT … DO UPDATE …
RETURNING` upsert a single atomic statement. A surrogate id would allow duplicate
(bucket, window) rows and break the count under concurrency.

**Primary keys are `uuid`.** The schema declares `@db.Uuid` with a client-side `uuid()`
default, so the API supplies an id without asking the database and the same id appears in
URLs and JSON. The one statement that generates an id in SQL is the booking CTE
(`gen_random_uuid()`), because it bypasses Prisma and must not depend on the client.

**Timestamps are `timestamptz(3)`.** `timestamptz` stores an absolute instant, so a value
does not depend on the writer's or reader's session time zone; the `(3)` keeps millisecond
precision so ordering is stable and values round-trip. Rendering in IST is a presentation
rule, not stored state (D15).

**`currency` is `char(3)` defaulting to `INR`.** D14 fixes INR for this product and the
column records the code per row, so a different currency is representable without a
migration. The fixed width means a padded `INR ` reads back as `INR`; the API only ever
writes the default.
