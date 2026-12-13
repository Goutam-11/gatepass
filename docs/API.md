# Gatepass API

The HTTP contract of the deployed Gatepass API. Every statement here is derived from
`apps/api/src`; the source file that decides a behaviour is named in the section that
describes it. A reviewer with a terminal can use this document to call the deployed
Worker and predict the status code before making the request.

Deployed base URL: `https://gatepass.goutamkumar-sharmq.workers.dev`

The same Worker serves the SPA and the API on one origin (D2). There is no CORS
preflight and no `Access-Control-Allow-Origin` header: requests from another origin are
rejected by the browser, `curl` is unaffected.

## 1. Transport

| Property | Value |
| --- | --- |
| Base URL (deployed) | `https://gatepass.goutamkumar-sharmq.workers.dev` |
| Base URL (local Worker) | `http://127.0.0.1:8788` (`wrangler dev`) |
| Request bodies | JSON only, `Content-Type: application/json` |
| Body size cap | 256 kB (`express.json({ limit: "256kb" })` in `app.ts`) |
| Response bodies | JSON, `application/json; charset=utf-8`, except `204 No Content` |
| Times | ISO-8601 UTC on the wire (`2027-03-02T04:30:00.000Z`) |
| Money | Integer paise; `currency` is the ISO-4217 code, always `"INR"` in the seed |
| IDs | UUID strings |
| Authentication | `Authorization: Bearer <jwt>` |
| Rate limiting | Register 5/min/IP, login 10/min/IP, booking 20/min/user (§4) |
| Idempotency | Optional `Idempotency-Key` header on `POST /api/events/:id/book` (§9.1) |
| Caching | The three public event reads are shared-cacheable for 30 s; anything that depends on the caller is not (§2.5) |

A malformed JSON body is answered before routing with `400` and
`{"error":{"code":"VALIDATION","message":"The request body could not be read."}}`;
an oversized body with `413` and `"The request body is too large."`
(`apps/api/src/lib/httpErrors.ts`, `apps/api/src/app.ts`). Neither message echoes the
body.

### Calling it with `curl`

The demo accounts exist after `npm run seed` (D19). Their passwords come from
`SEED_ORGANIZER_PASSWORD` / `SEED_ADMIN_PASSWORD`; `scripts/seed.mjs` defaults both to
`Gatepass#2027` when the variables are unset.

```bash
BASE=https://gatepass.goutamkumar-sharmq.workers.dev
TOKEN=$(curl -s -X POST "$BASE/api/auth/login" \
  -H 'content-type: application/json' \
  -d '{"email":"organizer@gatepass.dev","password":"Gatepass#2027"}' \
  | jq -r .token)

curl -s "$BASE/api/events?city=Mumbai&pageSize=5"
curl -s "$BASE/api/events/74cf9e41-6660-4a2f-9a43-f746d259ffb8"
curl -s -H "Authorization: Bearer $TOKEN" "$BASE/api/events/mine"
curl -s -H "Authorization: Bearer $TOKEN" "$BASE/api/bookings/me"
```

## 2. Conventions

### 2.1 Event object

Every event read returns this object. It is the `EventRecord` type plus Prisma's row
mapping (`apps/api/src/events/types.ts`, `apps/api/src/events/repository.ts`).

| Field | Type | Notes |
| --- | --- | --- |
| `id` | string (uuid) | Primary key |
| `code` | string | Normalised `trim → uppercase`; globally unique, `^[A-Z0-9-]{4,32}$` |
| `name` | string | 1–200 characters after trimming |
| `venue` | string | 1–200 characters after trimming |
| `city` | string | `VARCHAR(80)`, never null; derived from the venue when the caller omits it (D33) |
| `category` | string | One of `concert`, `conference`, `sports`, `theatre`, `other` |
| `startsAt` | string (ISO-8601) | UTC; the public list only returns rows with `startsAt > now` |
| `pricePaise` | integer | Per seat; 0 ≤ value ≤ 214 748 364 |
| `currency` | string | 3 characters, default `"INR"` |
| `imageUrl` | string or null | `https` URL, ≤ 2048 characters, or null |
| `seatsTotal` | integer | Capacity, ≥ 1 |
| `seatsAvailable` | integer | Remaining inventory, 0 ≤ value ≤ `seatsTotal` |
| `organizerId` | string (uuid) | Owner; taken from the token on create, never from the body |
| `createdAt` | string (ISO-8601) | Row creation time |
| `updatedAt` | string (ISO-8601) | Last write time |

The admin console's row is the same object plus `organizerEmail`; no public read ever
contains that field (`apps/api/src/events/types.ts`, `AdminEventRecord`).

### 2.2 Booking object

`POST /api/events/:id/book` and `POST /api/bookings/:id/cancel` return this object
(`apps/api/src/bookings/types.ts`, `apps/api/src/bookings/booking.sql.ts`,
`toBookingRecord`):

| Field | Type | Notes |
| --- | --- | --- |
| `id` | string (uuid) | Booking id |
| `eventId` | string (uuid) | Booked event |
| `eventCode` | string | The event's code at read time |
| `userId` | string (uuid) | The buyer |
| `tickets` | integer | 1–10 per booking |
| `totalPaise` | integer | `pricePaise × tickets`, snapshotted at booking time |
| `status` | string | `confirmed` or `cancelled` |
| `bookedAt` | string (ISO-8601) | Booking time |
| `cancelledAt` | string (ISO-8601) or null | Null until cancelled |

`GET /api/bookings/me` returns the same fields plus a nested `event` object with
`code`, `name`, `venue`, `city`, `category`, `startsAt` and `imageUrl`
(`BookingWithEvent` in `apps/api/src/bookings/types.ts`).

### 2.3 Page envelope

Every list returns `{ "data": [...], "meta": { "page", "pageSize", "total" } }`
(`apps/api/src/lib/pagination.ts`). `page` and `pageSize` are query-string parameters:

| Parameter | Default | Accepted | Behaviour |
| --- | --- | --- | --- |
| `page` | 1 | digits, ≥ 1 | Anything else, including `0` and `-4`, means page 1 |
| `pageSize` | 12 | digits, 1–48 | Unparseable or below 1 → 12; above 48 → 48 |

The service asks for the total and the requested page at the same time, then clamps
the answer on arrival (`apps/api/src/events/service.ts`, `paginate`;
`apps/api/src/bookings/service.ts`, `mine`). A page in range — including an empty
result set — is answered from that single wait. Only a page past the end costs a
second read of the last page. A page past the end returns the last page rather than
`404`; an empty result set still reports `page: 1`. `total` and `data` are still two
statements, so a concurrent write can make `total` one request stale — inherent to
offset pagination and documented in the code.

List ordering is total, so rows cannot appear on two pages:

| List | Order |
| --- | --- |
| `GET /api/events` and `/search` | `startsAt ASC, id ASC` |
| `GET /api/events/mine` | `startsAt ASC, id ASC` |
| `GET /api/bookings/me` | `bookedAt DESC, id ASC` |

### 2.4 Error envelope

Every failure raised by a route uses one shape (`apps/api/src/app.ts`,
`respondWithError`):

```json
{
  "error": {
    "code": "VALIDATION",
    "message": "category must be one of concert, conference, sports, theatre, other.",
    "fields": { "category": "must be one of concert, conference, sports, theatre, other" }
  }
}
```

`fields` is present only when the code path attached a field map. `message` is written
for a human; `code` and `fields` are the stable contract. A `fields` key names the
request field, and its value is the reason without the field name repeated.

Three responses do not use this envelope: `/api/health` has its own
`{ ok, db, ... }` body (§10.1), `/api/geo` always returns the three location fields
(§10.2), and `204 No Content` has no body.

### 2.5 Caching and what a client may assume

Three public reads answer with a shared-cache directive and are stored in the
Worker's own cache (`apps/api/src/lib/httpCache.ts`, `apps/api/src/events/routes.ts`).

| Route | `Cache-Control` |
| --- | --- |
| `GET /api/events` | `public, s-maxage=30, stale-while-revalidate=60` |
| `GET /api/events/search` | `public, s-maxage=30, stale-while-revalidate=60` |
| `GET /api/events/:id` | `public, s-maxage=30, stale-while-revalidate=60` |
| `GET /api/events/mine` | `private, no-store` |
| `POST /api/events`, `PUT`/`DELETE /api/events/:id`, `POST /api/events/:id/add-seats` | `private, no-store` |
| `GET /api/geo` | `private, max-age=60` (unchanged, §10.2) |
| `/api/health`, `/api/auth/*`, `/api/bookings/*` | no `Cache-Control` header |

The private directive on `/api/events/mine` and on the event writes is set
before the auth guard runs, so a `401` or `403` carries it too — not only the
success that may never happen. The booking and auth routes set no directive at
all. They are not marked cacheable either, and a conforming shared cache must
not reuse a response to a request that carried `Authorization` (RFC 9111 §3.5);
the events router is the one place that says so explicitly.

**The effective TTL is 30 seconds.** `stale-while-revalidate` is on the wire as
agreed, but the two directives do not compose: `s-maxage` gives the response
proxy-revalidate semantics under RFC 9111, Cloudflare's cache-control reference
states that it disables `stale-while-revalidate`, and the Workers Cache API
ignores the token when it stores a response. The code records this where the
constants are declared rather than pretending the 60-second window exists. A hit
is answered from the cache without running the read, so it costs no Neon round
trip; a miss runs the read and stores the `200`.

The cache key is the normalised URL: scheme and host lower-cased, the default
port dropped, the fragment dropped, a trailing slash removed, query parameter
names sorted, and form encoding unified. No parameter is ever dropped, and
repeated names keep the order their values arrived in, so two different filters
cannot alias one page. `?pageSize=5&city=Jaipur` and `?city=Jaipur&pageSize=5`
share an entry; `?city=Jaipur` and `?city=Mumbai` do not.

Two rules follow, and both are observable:

- **A request carrying `Authorization` bypasses the cache entirely.** It is
  answered uncached and marked `private, no-store`, so a signed-in caller's
  response cannot become the anonymous page stored under the same URL. The
  events payload is role-independent today; the rule is written once, ahead of
  the handler, so it stays true if a public route ever stops being public.
- **A refused read is not stored.** The handler marks the response private
  before it produces the page, so a `400` from a bad filter or a `404` from a
  missing event is `private, no-store` and never enters the cache — the error
  middleware keeps the header the handler already set.

What a client may assume:

- A public page can be **up to 30 seconds old**. `seatsAvailable` is the part
  that moves, and a stale count can lose a click, never oversell: the booking
  statement re-checks `starts_at` and `seats_available` in the same `UPDATE`
  that takes the seats (§9), and a lost race is `409 EVENT_NOT_BOOKABLE`.
- There is no `ETag` and no `Last-Modified`, so there is no cheap revalidation:
  a request is either a cache hit or a full read.
- A write does not invalidate a cached page. `GET /api/events/mine` is uncached
  and immediate, but the public list can lag the write by up to 30 seconds.

## 3. Authentication

A single HS256 JWT, 24 hours, signed with the Worker's `JWT_SECRET`
(`apps/api/src/lib/tokens.ts`). The header is matched literally:

```
Authorization: Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9....
```

`Bearer ` is case-sensitive and required; an absent header, a different scheme, an
empty token, an expired token, a bad signature, a non-HS256 algorithm, or a token whose
`sub` / `role` / `email` claims are missing or of the wrong shape all produce the same
`401 NOT_AUTHENTICATED` (`apps/api/src/auth/guard.ts`, `bearerClaims`).

### 3.1 Claims

```json
{
  "sub": "995cd0ad-5283-406e-8ed3-cfe8952ac1b7",
  "role": "ORGANIZER",
  "email": "organizer@gatepass.dev",
  "iat": 1797102103,
  "exp": 1797188503
}
```

`sub` is the user id, `iat` is issued-at, `exp` is exactly 24 hours later. The role
lives in the token: after `become-organizer`, the **new** token carries
`ORGANIZER` and the old token continues to say `USER` until it expires
(`apps/api/tests/unit/authRoutes.test.ts` pins this). No token revocation list exists.

### 3.2 Roles

| Role | Meaning |
| --- | --- |
| `USER` | May read the catalogue, book, cancel their own bookings, read their own bookings |
| `ORGANIZER` | Everything a USER may do, plus create events and mutate the events they own |
| `ADMIN` | Everything an ORGANIZER may do, for every event, regardless of owner |

`POST /api/auth/become-organizer` promotes `USER → ORGANIZER` once and is idempotent:
an `ORGANIZER` stays an `ORGANIZER`, and an `ADMIN` stays an `ADMIN`
(`apps/api/src/auth/service.ts`, `ORGANIZER_UPGRADE`).

### 3.3 401 versus 403

| Response | When |
| --- | --- |
| `401 NOT_AUTHENTICATED` | The request is not provably from a signed-in user: no bearer token, malformed token, bad signature, expired token. Also `become-organizer` when the token's user row has disappeared. |
| `403 FORBIDDEN` | The caller is signed in, but is not allowed to do this: a `USER` publishing an event, or a non-owner (and non-`ADMIN`) mutating an event. |

The guards are in `apps/api/src/auth/guard.ts`; the ownership rule (D11) is in
`apps/api/src/events/service.ts`, `requireMutableEvent`. Ownership is checked **after**
the event is loaded, so an existing event owned by somebody else is `403` while a
non-existent id is `404`; a caller can therefore distinguish "exists but not mine" from
"does not exist". That is the price of the more useful `404`/`403` split and is
deliberate.

### 3.4 Password storage

Registration hashes with PBKDF2-HMAC-SHA256, 100 000 iterations, a 16-byte random salt,
and a self-describing record (`pbkdf2$sha256$100000$<salt>$<hash>`), so the iteration
count can be raised later without invalidating old rows
(`apps/api/src/lib/password.ts`). 100 000 is the `workerd` ceiling: it refuses larger
PBKDF2 counts at runtime with `NotSupportedError`, which never reproduces in Node.
OWASP's 600 000 recommendation is unreachable on this platform; the rate limits carry
the remaining weight. Login verifies in constant time and treats an unparseable stored
record as a failed login, never a `500`.

## 4. Rate limiting

Counting happens in Postgres, not in a Cloudflare location: one atomic
`INSERT ... ON CONFLICT ... DO UPDATE ... RETURNING` per request against
`rate_limit_windows` (`apps/api/src/lib/rateLimitCounter.ts`,
`apps/api/src/lib/postgresRateLimiter.ts`). The fixed window starts at the minute
boundary (`floor(now / 60 s) * 60 s`), and a request is allowed while the incremented
count is ≤ the limit.

| Route | Key | Limit | Window | Bucket |
| --- | --- | --- | --- | --- |
| `POST /api/auth/register` | Client IP | 5 | 60 s | `register:<ip>` |
| `POST /api/auth/login` | Client IP | 10 | 60 s | `login:<ip>` |
| `POST /api/events/:id/book` | Authenticated user id | 20 | 60 s | `book:<user-id>` |

Of the three, only the booking budget can be saved: a replay of an
`Idempotency-Key` is answered before the limiter runs, so retrying a booking is free
(§9.1). Register and login have no such shortcut.

The IP is `cf-connecting-ip`, then Express's `req.ip`, then the literal `"unknown"`
(`apps/api/src/lib/rateLimit.ts`, `clientIpOf`). `CF-Connecting-IP` is always present
in production. The booking budget is keyed on the JWT subject because a shared office
address must not let one user spend everybody's attempts
(`apps/api/src/bookings/routes.ts`).

Ordering, which is what makes the limits predictable:

- Register and login are limited **before** their bodies are validated. An attempt
  with a weak password, a duplicate email or the wrong password still spends budget.
  A body that cannot be parsed is rejected by `express.json` before the router and is
  **not** charged.
- Booking is limited **after** authentication and **before** ticket validation. An
  anonymous request spends nobody's budget; an authenticated request with
  `tickets: 0` spends the caller's budget and then gets `400`. A well-formed
  `Idempotency-Key` is looked up before the charge: a replay returns the booking the
  key already made and spends **no** budget, while a malformed key is charged and then
  refused `400 VALIDATION` (§9.1).
- Event reads and writes have no rate limit.
- If the counter query fails, the limiter logs and allows the request (fail-open);
  an unavailable database must not lock everybody out of signing in. A misconfigured
  `createApp` with no `DATABASE_URL` also has no limiters, and the auth routes are not
  mounted at all in that configuration.

A refused request is:

```http
HTTP/2 429
Retry-After: 60
Content-Type: application/json; charset=utf-8
```

```json
{ "error": { "code": "RATE_LIMITED", "message": "Too many login attempts. Try again in a minute." } }
```

The three messages are fixed:

| Route | Message |
| --- | --- |
| Register | `Too many registration attempts. Try again in a minute.` |
| Login | `Too many login attempts. Try again in a minute.` |
| Booking | `Too many booking attempts. Try again in a minute.` |

Because the window is fixed and shared per minute, a client that spends its last
attempt at `12:00:59` gets a fresh budget at `12:01:00`.

## 5. Seeded catalogue used in the examples

`npm run seed` (D19) upserts two users and nine events in four cities; one event is
deliberately sold out. The values below are the seed's (`scripts/seed.mjs`) and the ids
and timestamps are those of the deployed database captured on 2026-12-13.

| Code | Id (deployed) | Name | City | Category | Price (paise) | Seats (seed) | StartsAt (UTC) |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `GP-NEON-NIGHTS` | `bfdc84a7-27bf-4a0f-8b23-682bdda5f5e2` | Neon Nights: Synthwave Live | Jaipur | concert | 149900 | 240 | 2027-02-14T13:30:00.000Z |
| `GP-FOUNDERS-TABLE` | `74cf9e41-6660-4a2f-9a43-f746d259ffb8` | Founders Table 2027 | Jaipur | conference | 499900 | 120, **0 available** | 2027-03-02T04:30:00.000Z |
| `GP-RAJASTHAN-DERBY` | `571c34bc-31ca-4b86-9815-78c53bafc5c4` | Rajasthan Derby | Jaipur | sports | 89900 | 500 | 2027-03-14T10:30:00.000Z |
| `GP-RANGOLI-KATHAK` | `fa667888-7ec0-471b-bc30-3fea3528e837` | Rangoli: A Kathak Evening | Jaipur | theatre | 74900 | 180 | 2027-03-27T14:00:00.000Z |
| `GP-PINK-CITY-LIT` | `cc28b014-fc5d-4aeb-ac9e-dfb495c51e66` | Pink City Lit Fest | Jaipur | conference | 249900 | 300 | 2027-04-10T05:30:00.000Z |
| `GP-JAIPUR-FOOD-CARNIVAL` | `978671d6-f925-4170-b146-e556235ab5fa` | Jaipur Food Carnival | Jaipur | other | 59900 | 400 | 2027-04-24T12:30:00.000Z |
| `GP-MONSOON-SESSIONS` | `cbfa9274-3a76-4b2c-b65b-2b405c05bd16` | Monsoon Sessions: Live at the Dome | Mumbai | concert | 189900 | 450 | 2027-05-09T13:30:00.000Z |
| `GP-GARDEN-CITY-DESIGN` | `ea7a7391-15b0-4701-b796-b96c679c5f2c` | Garden City Design Week | Bengaluru | conference | 349900 | 220 | 2027-06-06T04:30:00.000Z |
| `GP-SIRI-FORT-SUMMER` | `fa2ff600-1b6c-4973-87c2-a71658a39f5b` | Siri Fort Summer Theatre | New Delhi | theatre | 84900 | 300 | 2027-07-17T13:00:00.000Z |

"Seats (seed)" means `seatsTotal`/`seatsAvailable` as the seed inserts them on first
run. Inventory is live data: bookings decrement `seatsAvailable` and cancellations
restore it, and a rerun of the seed never rewrites either counter
(`scripts/seed.mjs`, "no-seat-rewrite rule"). When this document was captured the
deployed rows had drifted where the QA runs had booked: `GP-NEON-NIGHTS` was 237/240,
`GP-RAJASTHAN-DERBY` 499/500, and the other seven still matched the seed.
`npm run seed:reset` is destructive and re-creates every event with a new id, so the id
column above changes after a reset.

The seed schedules each event at the next occurrence of its month/day/time in
`Asia/Kolkata`, strictly after now. The dates above are that calculation at capture
time; a later seed run moves an event forward to the next year once its date passes.

## 6. Endpoints at a glance

Sixteen routes across five routers. "Bearer" means the route requires a valid
`Authorization: Bearer` token; "Role" is the additional role or ownership rule.

| # | Method | Path | Auth | Role | Rate limit | Success |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | POST | `/api/auth/register` | public | — | 5/min/IP | 201 |
| 2 | POST | `/api/auth/login` | public | — | 10/min/IP | 200 |
| 3 | POST | `/api/auth/become-organizer` | Bearer | any signed-in user | — | 200 |
| 4 | GET | `/api/events` | public | — | — | 200 |
| 5 | GET | `/api/events/search` | public | — | — | 200 |
| 6 | GET | `/api/events/mine` | Bearer | any; ADMIN sees all | — | 200 |
| 7 | GET | `/api/events/:id` | public | — | — | 200 |
| 8 | POST | `/api/events` | Bearer | ORGANIZER or ADMIN | — | 201 |
| 9 | PUT | `/api/events/:id` | Bearer | owner or ADMIN | — | 200 |
| 10 | DELETE | `/api/events/:id` | Bearer | owner or ADMIN | — | 204 |
| 11 | POST | `/api/events/:id/add-seats` | Bearer | owner or ADMIN | — | 200 |
| 12 | POST | `/api/events/:id/book` | Bearer | any signed-in user | 20/min/user | 201 |
| 13 | POST | `/api/bookings/:id/cancel` | Bearer | the booking's owner | — | 200 |
| 14 | GET | `/api/bookings/me` | Bearer | any signed-in user | — | 200 |
| 15 | GET | `/api/health` | public | — | — | 200 or 503 |
| 16 | GET | `/api/geo` | public | — | — | 200 |

Routes 4, 5 and 7 are the only responses a shared cache may store (§2.5); route 12
accepts the optional `Idempotency-Key` header (§9.1). Every other route is
`private, no-store` or carries no cache directive.

Routers are mounted in this order in `apps/api/src/app.ts`: `/api/health`,
`/api/geo`, `/api/auth`, `/api/events`, `/api/bookings` (the booking router is mounted
at `/api` because its routes live under two prefixes). Anything else falls through to
a `404 NOT_FOUND` with message `"No such route."`, including a known path with an
unsupported method. If `DATABASE_URL` or `JWT_SECRET` is missing, the auth, event and
booking routers are not mounted at all; their paths then also fall through to that
`404`, while health and geo keep answering.

A single event is returned as the bare object, not wrapped in `{ data, meta }`.

## 7. Auth endpoints

Routes: `apps/api/src/auth/routes.ts`. Validation: `credentials.ts`. Service:
`service.ts`. Guards: `../auth/guard.ts`.

### 7.1 `POST /api/auth/register`

| | |
| --- | --- |
| Auth | Public |
| Rate limit | 5 per 60 s per client IP, charged before validation |
| Success | `201 Created` |

Creates a `USER` account and returns a token for it. It cannot create an `ORGANIZER`
or `ADMIN` account; promotion is a separate call.

Request body:

| Field | Type | Required | Validation |
| --- | --- | --- | --- |
| `email` | string | yes | Trimmed and lowercased, then checked against `^[^\s@]+@[^\s@]+\.[^\s@]+$` — no whitespace, one `@`, a dot in the domain. `not-an-email`, `asha@` and `asha@example` are refused; `+` tags and multi-label domains are accepted (`credentials.ts`, `normalizeEmail` then `assertEmailFormat`) |
| `password` | string | yes | At least 8 characters; no other composition rule |

```json
{ "email": "  Reviewer@Example.COM ", "password": "correct-horse" }
```

`201` response:

```json
{
  "token": "<jwt>",
  "user": {
    "id": "<uuid>",
    "email": "reviewer@example.com",
    "role": "USER"
  }
}
```

`<jwt>` is the token described in §3 and `<uuid>` is the new user id; both are
generated per request. The email in the response is the normalised one, not the
submitted casing.

| Status | Code | Condition |
| --- | --- | --- |
| 201 | — | Account created |
| 400 | `VALIDATION` | `email` missing, not a string, or blank (`{"email":"is required"}`); **or** present but not shaped like an address (`{"email":"is not a valid email"}`, message `"Email is not valid."`); `password` not a string or shorter than 8 (`{"password":"must be at least 8 characters"}`) |
| 409 | `EMAIL_TAKEN` | The normalised email already exists (`fields: {"email":"is already registered"}`) |
| 429 | `RATE_LIMITED` | Sixth attempt from this IP inside the window |
| 500 | `INTERNAL_ERROR` | Unexpected failure |

Check order: rate limit → email presence and shape → password → duplicate insert.
The format check runs before the password is hashed, so a malformed address
cannot spend a 100 000-iteration PBKDF2. A request that fails validation still
spent one of the five attempts. The format check is **register-only**: login
deliberately does not apply it (§7.2).

### 7.2 `POST /api/auth/login`

| | |
| --- | --- |
| Auth | Public |
| Rate limit | 10 per 60 s per client IP, charged before validation |
| Success | `200 OK` |

Request body: `email` and `password`. The email is trimmed and lowercased exactly as
registration does it, but the **format check is not applied**: a malformed address is
treated as an unknown account and answers the same `401`. The password is not
length-checked on this path: a missing or non-string password simply fails verification.

```json
{ "email": "organizer@gatepass.dev", "password": "Gatepass#2027" }
```

`200` response, with a real deployed user id:

```json
{
  "token": "<jwt>",
  "user": {
    "id": "995cd0ad-5283-406e-8ed3-cfe8952ac1b7",
    "email": "organizer@gatepass.dev",
    "role": "ORGANIZER"
  }
}
```

| Status | Code | Condition |
| --- | --- | --- |
| 200 | — | Credentials match |
| 400 | `VALIDATION` | `email` missing, not a string, or blank (`"Email is required."`, `fields.email`) |
| 401 | `INVALID_CREDENTIALS` | Unknown email, a malformed (non-blank) email, **or** wrong password — deliberately the same code and message (`"Invalid email or password."`), so the response does not reveal which |
| 429 | `RATE_LIMITED` | Eleventh attempt from this IP inside the window |
| 500 | `INTERNAL_ERROR` | Unexpected failure |

A request with a valid email and no password is `401 INVALID_CREDENTIALS`, not `400`;
the missing password only fails verification. A blank email is `400` because
normalisation refuses it first. A malformed but non-blank address is `401`, exactly
like an unknown one: applying registration's format check here would give the endpoint
a second, distinguishable failure mode for the same question, and would tell a caller
which strings are accounts.

An unknown email and a wrong password do the same work. `login()` always runs one
PBKDF2-HMAC-SHA256 verification: against the account's stored record when the email is
known, and against a fixed dummy record (`DUMMY_PASSWORD_HASH` in
`apps/api/src/lib/password.ts` — a real `pbkdf2$sha256$100000$…` record whose random
plaintext was discarded when it was generated) when it is not. Both paths then throw
the same `401 INVALID_CREDENTIALS` with the same message, envelope and headers, so
neither the bytes nor the work left undone distinguishes them. Timing is **equalised,
not proven constant**: the dummy removes the PBKDF2-shaped difference, not every timing
source — the database lookup, request parsing and scheduler noise remain — and the
`10/min/IP` budget above bounds how many samples an attacker can take. The spec asserts
the work (exactly one `verifyPassword` call on each failure path) rather than elapsed
milliseconds, which would flake in CI.

### 7.3 `POST /api/auth/become-organizer`

| | |
| --- | --- |
| Auth | Bearer |
| Role | Any signed-in user |
| Body | Ignored; send none |
| Success | `200 OK` |

Promotes the caller to `ORGANIZER` (a `USER` becomes `ORGANIZER`; `ORGANIZER` and
`ADMIN` are unchanged) and returns a fresh token carrying the role. The database row
is updated in the same request, so subsequent logins also return the new role.

```http
POST /api/auth/become-organizer HTTP/2
Authorization: Bearer <jwt>
```

```json
{
  "token": "<new jwt>",
  "user": {
    "id": "995cd0ad-5283-406e-8ed3-cfe8952ac1b7",
    "email": "organizer@gatepass.dev",
    "role": "ORGANIZER"
  }
}
```

| Status | Code | Condition |
| --- | --- | --- |
| 200 | — | Promoted (or already promoted) |
| 401 | `NOT_AUTHENTICATED` | No or invalid token, or the token is valid but the user row no longer exists (`service.ts`) |
| 500 | `INTERNAL_ERROR` | Unexpected failure |

Idempotent: calling it twice returns the same role; only the token and its `iat`/`exp`
change.

## 8. Event endpoints

Routes: `apps/api/src/events/routes.ts`. Query parsing and body validation:
`validation.ts`. Business rules: `service.ts`. Filters: `filter.ts`. City derivation:
`city.ts`. Row mapping: `repository.ts`.

### 8.1 `GET /api/events`

| | |
| --- | --- |
| Auth | Public |
| Success | `200 OK` |
| Purpose | The catalogue: every upcoming event, filtered and paginated |
| Cache-Control | `public, s-maxage=30, stale-while-revalidate=60` (§2.5) |

This is the brief's list endpoint. It is exactly the search endpoint with no required
filter (D18): `/api/events` and `/api/events/search` share `parseEventQuery` and
`browse`, so they cannot diverge.

Query parameters (all optional; all arrive as strings):

| Parameter | Match | Notes |
| --- | --- | --- |
| `q` | `name` **or** `venue` contains, case-insensitive | `%`, `_` and `\` in the value are escaped and matched literally (`filter.ts`, `escapeLike`) |
| `venue` | `venue` contains, case-insensitive | |
| `city` | `city` equals, case-insensitive | Exact city, not a fragment: `Jaipur` matches, `Jai` does not (D33) |
| `category` | Exact enum | Invalid value → `400 VALIDATION` |
| `from` | `startsAt >= from` | Date string; inclusive |
| `to` | `startsAt <= to` | Date string; inclusive; `from > to` → `400 VALIDATION` |
| `minPrice` | `pricePaise >= minPrice` | Digits only; interpreted as paise; `min > max` → `400 VALIDATION` |
| `maxPrice` | `pricePaise <= maxPrice` | Digits only; above 2147483647 → `400 VALIDATION` |
| `page`, `pageSize` | Pagination | §2.3 |

Empty or whitespace-only values mean "do not filter". A value that is a repeated
parameter arrives as an array, and `text()` accepts only strings, so a repeated
parameter is ignored rather than treated as an error (`validation.ts`).

Only events with `startsAt > now` are returned. Past events remain readable by id
(§8.4) and in the organizer console (§8.3), but never in the public list.

Example: `GET /api/events?city=Mumbai`

```json
{
  "data": [
    {
      "id": "cbfa9274-3a76-4b2c-b65b-2b405c05bd16",
      "code": "GP-MONSOON-SESSIONS",
      "name": "Monsoon Sessions: Live at the Dome",
      "venue": "NSCI Dome, Mumbai",
      "city": "Mumbai",
      "category": "concert",
      "startsAt": "2027-05-09T13:30:00.000Z",
      "pricePaise": 189900,
      "currency": "INR",
      "imageUrl": "https://images.unsplash.com/photo-1492684223066-81342ee5ff30?auto=format&fit=crop&w=1200&q=70",
      "seatsTotal": 450,
      "seatsAvailable": 450,
      "organizerId": "995cd0ad-5283-406e-8ed3-cfe8952ac1b7",
      "createdAt": "2026-12-12T17:57:22.366Z",
      "updatedAt": "2026-12-12T17:57:43.915Z"
    }
  ],
  "meta": { "page": 1, "pageSize": 12, "total": 1 }
}
```

The full catalogue with no parameters returns all nine rows on page 1
(`meta.total: 9`, `pageSize: 12`). Adding `category=concert` to the Mumbai filter would
still return this one row; `city=Jaipur&category=concert` returns `GP-NEON-NIGHTS`.

| Status | Code | Condition |
| --- | --- | --- |
| 200 | — | Page returned, including an empty page |
| 400 | `VALIDATION` | Bad `category`, unparseable `from`/`to`, non-digit price, inverted `from`/`to` or `minPrice`/`maxPrice` |
| 500 | `INTERNAL_ERROR` | Unexpected database failure |

### 8.2 `GET /api/events/search`

| | |
| --- | --- |
| Auth | Public |
| Success | `200 OK` |
| Cache-Control | `public, s-maxage=30, stale-while-revalidate=60` (§2.5) |

Identical to `GET /api/events` in parameters, response shape, ordering and status
codes; only the path differs. The brief asked for a search endpoint and D18 makes the
list the search with zero filters. `GET /api/events/search?q=neon&category=concert`
and `GET /api/events?q=neon&category=concert` return the same body.

An invalid filter is `400`, never an ignored parameter:

```json
{
  "error": {
    "code": "VALIDATION",
    "message": "category must be one of concert, conference, sports, theatre, other.",
    "fields": { "category": "must be one of concert, conference, sports, theatre, other" }
  }
}
```

### 8.3 `GET /api/events/mine`

| | |
| --- | --- |
| Auth | Bearer |
| Role | Any signed-in user; the result depends on the role |
| Query | `page`, `pageSize` only |
| Success | `200 OK` |
| Cache-Control | `private, no-store` (§2.5) |

The organizer console. Unlike the public list it includes past and sold-out events and
does not accept the catalogue filters (they are ignored; only pagination is read —
`service.ts`, `mine`).

| Caller | Rows returned | Row shape |
| --- | --- | --- |
| `ORGANIZER` | Events whose `organizerId` is the caller's id | Normal event object |
| `USER` | None (a USER owns nothing) | `{ "data": [], "meta": { "page": 1, "pageSize": 12, "total": 0 } }` |
| `ADMIN` | Every event in the catalogue | Normal event object plus `organizerEmail` |

Example for an `ADMIN`, one row trimmed to the fields that differ:

```json
{
  "data": [
    {
      "id": "cc28b014-fc5d-4aeb-ac9e-dfb495c51e66",
      "code": "GP-PINK-CITY-LIT",
      "name": "Pink City Lit Fest",
      "venue": "Hotel Clarks Amer, Jaipur",
      "city": "Jaipur",
      "category": "conference",
      "startsAt": "2027-04-10T05:30:00.000Z",
      "pricePaise": 249900,
      "currency": "INR",
      "imageUrl": "https://images.unsplash.com/photo-1512820790803-83ca734da794?auto=format&fit=crop&w=1200&q=70",
      "seatsTotal": 300,
      "seatsAvailable": 300,
      "organizerId": "995cd0ad-5283-406e-8ed3-cfe8952ac1b7",
      "createdAt": "2026-12-12T10:11:41.356Z",
      "updatedAt": "2026-12-12T17:57:43.695Z",
      "organizerEmail": "organizer@gatepass.dev"
    }
  ],
  "meta": { "page": 1, "pageSize": 12, "total": 9 }
}
```

An `ORGANIZER`'s rows do **not** contain `organizerEmail` at all — absent, not null
(`apps/api/tests/unit/eventRoutes.test.ts`).

| Status | Code | Condition |
| --- | --- | --- |
| 200 | — | Page returned, including the empty USER page |
| 401 | `NOT_AUTHENTICATED` | No or invalid token |
| 500 | `INTERNAL_ERROR` | Unexpected failure |

### 8.4 `GET /api/events/:id`

| | |
| --- | --- |
| Auth | Public |
| Success | `200 OK` |
| Added by | D32 (beyond the brief) |
| Cache-Control | `public, s-maxage=30, stale-while-revalidate=60` (§2.5) |

One event by id, including sold-out and already-started events. Unlike the list, this
read applies no clock and no ownership filter: it is the public catalogue's by-id
lookup. An id that is not a UUID shape is refused before the store; the same guard
now covers the three write routes too (§11.4).

Example: `GET /api/events/74cf9e41-6660-4a2f-9a43-f746d259ffb8` (the deliberately sold
out event)

```json
{
  "id": "74cf9e41-6660-4a2f-9a43-f746d259ffb8",
  "code": "GP-FOUNDERS-TABLE",
  "name": "Founders Table 2027",
  "venue": "Jaipur Convention Centre, Sitapura",
  "city": "Jaipur",
  "category": "conference",
  "startsAt": "2027-03-02T04:30:00.000Z",
  "pricePaise": 499900,
  "currency": "INR",
  "imageUrl": "https://images.unsplash.com/photo-1540575467063-178a50c2df87?auto=format&fit=crop&w=1200&q=70",
  "seatsTotal": 120,
  "seatsAvailable": 0,
  "organizerId": "995cd0ad-5283-406e-8ed3-cfe8952ac1b7",
  "createdAt": "2026-12-12T10:11:40.645Z",
  "updatedAt": "2026-12-12T17:57:43.290Z"
}
```

| Status | Code | Condition |
| --- | --- | --- |
| 200 | — | Id found, whether upcoming, past or sold out |
| 404 | `NOT_FOUND` | Unknown id, **or** an id that is not a UUID shape. Both answer `{"error":{"code":"NOT_FOUND","message":"No such event."}}` before any query for the malformed case (`service.ts`, `get`, uses `isUuid`) |
| 500 | `INTERNAL_ERROR` | Unexpected failure |

The route is registered after `/search` and `/mine` on purpose: Express matches in
registration order, so those literal paths cannot be captured by `:id`.

### 8.5 `POST /api/events`

| | |
| --- | --- |
| Auth | Bearer |
| Role | `ORGANIZER` or `ADMIN`; a `USER` gets `403` |
| Success | `201 Created` |

Publishes an event. `organizerId` and `seatsAvailable` are never read from the body:
the owner is the token's `sub`, and available seats start equal to `seatsTotal`.

Request body:

| Field | Type | Required | Rule |
| --- | --- | --- | --- |
| `code` | string | yes | Trimmed and uppercased; `^[A-Z0-9-]{4,32}$`; globally unique |
| `name` | string | yes | 1–200 characters after trimming |
| `venue` | string | yes | 1–200 characters after trimming |
| `city` | string | no | If present and non-blank: trimmed, ≤ 80 characters. If absent/blank: derived from the venue's last comma segment (`city.ts`, `deriveCity`) |
| `category` | string | yes | One of `concert`, `conference`, `sports`, `theatre`, `other` |
| `startsAt` | string | yes | Parsed by `new Date(...)`; must be strictly after the server's `now` |
| `pricePaise` | integer | yes | 0 ≤ value ≤ 214748364 (`floor(2147483647 / 10)`, because one booking may take ten tickets and `bookings.total_paise` is int4) |
| `imageUrl` | string or null | no | If present: `https` URL, ≤ 2048 characters. Absent or null becomes `null` |
| `seatsTotal` | integer | yes | ≥ 1, ≤ 2147483647 |

Unknown body fields are ignored. A body that is not a JSON object (including an array)
is `400 VALIDATION` with `"A JSON object body is required."`.

```json
{
  "code": "gp-design-summit",
  "name": "Design Summit 2027",
  "venue": "Hyderabad International Convention Centre, Hyderabad",
  "category": "conference",
  "startsAt": "2027-09-18T04:30:00.000Z",
  "pricePaise": 299900,
  "seatsTotal": 300
}
```

`201` response (generated fields are marked; every other value follows from the
request and the seed's conventions):

```json
{
  "id": "<uuid>",
  "code": "GP-DESIGN-SUMMIT",
  "name": "Design Summit 2027",
  "venue": "Hyderabad International Convention Centre, Hyderabad",
  "city": "Hyderabad",
  "category": "conference",
  "startsAt": "2027-09-18T04:30:00.000Z",
  "pricePaise": 299900,
  "currency": "INR",
  "imageUrl": null,
  "seatsTotal": 300,
  "seatsAvailable": 300,
  "organizerId": "995cd0ad-5283-406e-8ed3-cfe8952ac1b7",
  "createdAt": "<timestamp>",
  "updatedAt": "<timestamp>"
}
```

The city was derived from the venue's last comma segment, the code was uppercased, and
`currency` defaulted to `INR`.

| Status | Code | Condition |
| --- | --- | --- |
| 201 | — | Created |
| 400 | `VALIDATION` | First failing field. Validation runs in this order: `venue`, `code`, `name`, `city`, `category`, `startsAt`, `pricePaise`, `imageUrl`, `seatsTotal` (`validation.ts`, `assertEventCreate`). An empty object therefore reports `"venue is required."` |
| 400 | `EVENT_CODE_INVALID` | `code` absent/not a string (`"Event code must be text."`) or not matching the pattern (`"Event code must be 4 to 32 characters using letters, digits or hyphens."`) |
| 401 | `NOT_AUTHENTICATED` | No or invalid token |
| 403 | `FORBIDDEN` | Valid token with role `USER` (`"You do not have access to this resource."`) |
| 409 | `EVENT_CODE_TAKEN` | The normalised code already exists (`fields.code: "is already taken"`) |
| 500 | `INTERNAL_ERROR` | Unexpected failure |

Check order: auth → role → body validation → unique index. A `USER` with a malformed
body gets `403`, not `400`.

### 8.6 `PUT /api/events/:id`

| | |
| --- | --- |
| Auth | Bearer |
| Role | The event's owner or an `ADMIN` |
| Success | `200 OK` |

A `PUT` that behaves like a `PATCH`: only the keys present are validated and written
(`validation.ts`, `assertEventUpdate`). The response is the full updated event.

Accepted keys are the create fields except `seatsTotal`, which cannot be changed here.
Sending `seatsTotal` — with any value, including `null` — is `400`:

```json
{
  "error": {
    "code": "VALIDATION",
    "message": "seatsTotal cannot be changed here; use POST /api/events/:id/add-seats.",
    "fields": { "seatsTotal": "cannot be changed here; use POST /api/events/:id/add-seats" }
  }
}
```

An empty object, or a body containing only unknown keys, is
`400 VALIDATION` `"No updatable fields were provided."`.

City rules (D33): an explicit non-blank `city` wins; otherwise a patch that changes
`venue` re-derives the city from the new venue; a patch that changes neither leaves the
column untouched. A blank `city` (and no venue move) is treated as "not provided".

Example: move `GP-PINK-CITY-LIT` to New Delhi.

```http
PUT /api/events/cc28b014-fc5d-4aeb-ac9e-dfb495c51e66
Authorization: Bearer <jwt>
Content-Type: application/json

{ "venue": "Kamani Auditorium, New Delhi" }
```

`200` response (trimmed to the fields that move):

```json
{
  "id": "cc28b014-fc5d-4aeb-ac9e-dfb495c51e66",
  "code": "GP-PINK-CITY-LIT",
  "name": "Pink City Lit Fest",
  "venue": "Kamani Auditorium, New Delhi",
  "city": "New Delhi",
  "category": "conference",
  "startsAt": "2027-04-10T05:30:00.000Z",
  "pricePaise": 249900,
  "currency": "INR",
  "imageUrl": "https://images.unsplash.com/photo-1512820790803-83ca734da794?auto=format&fit=crop&w=1200&q=70",
  "seatsTotal": 300,
  "seatsAvailable": 300,
  "organizerId": "995cd0ad-5283-406e-8ed3-cfe8952ac1b7",
  "createdAt": "2026-12-12T10:11:41.356Z",
  "updatedAt": "<timestamp>"
}
```

| Status | Code | Condition |
| --- | --- | --- |
| 200 | — | Updated |
| 400 | `VALIDATION` | Invalid partial body, `seatsTotal` present, no updatable fields, `startsAt` not in the future, or any other field rule from §8.5 |
| 401 | `NOT_AUTHENTICATED` | No or invalid token |
| 403 | `FORBIDDEN` | Signed in but neither the owner nor an `ADMIN` (`"You do not have access to this event."`) |
| 404 | `NOT_FOUND` | The event does not exist, **or** `:id` is not a UUID shape — both `"No such event."`, and the shape is refused before the store |
| 409 | `EVENT_CODE_TAKEN` | A `code` change collides with another event |
| 500 | `INTERNAL_ERROR` | Unexpected failure |

Check order: auth → id shape (`404`) → load event → `404` if absent → `403` if not
the owner/admin → body validation → write. Ownership is settled before the body is
read, so a stranger with an invalid body gets `403`, and a body cannot be used to
probe the schema. This is pinned by the IDOR tests in
`apps/api/tests/unit/eventRoutes.test.ts`.

### 8.7 `DELETE /api/events/:id`

| | |
| --- | --- |
| Auth | Bearer |
| Role | The event's owner or an `ADMIN` |
| Success | `204 No Content` (empty body) |

Deletes an event **only if it has never been booked**. A booking in either status —
`confirmed` or `cancelled` — blocks the delete with `409 EVENT_HAS_BOOKINGS`. The guard
is the database's `ON DELETE RESTRICT` on `bookings.event_id`, not an application
pre-check (D31), so a booking that commits while the delete is in flight cannot be
cascaded away (`apps/api/src/events/repository.ts`, `remove`; `lib/prismaErrors.ts`,
`isRefusedDelete`).

```http
DELETE /api/events/cc28b014-fc5d-4aeb-ac9e-dfb495c51e66
Authorization: Bearer <jwt>
```

| Status | Code | Condition |
| --- | --- | --- |
| 204 | — | Deleted; no body |
| 401 | `NOT_AUTHENTICATED` | No or invalid token |
| 403 | `FORBIDDEN` | Signed in as neither owner nor `ADMIN` |
| 404 | `NOT_FOUND` | The event is already gone, including a second delete of the same id, **or** `:id` is not a UUID shape — refused before the store |
| 409 | `EVENT_HAS_BOOKINGS` | Any booking references the event (`"This event has bookings and cannot be deleted."`) |
| 500 | `INTERNAL_ERROR` | Unexpected failure |

The service distinguishes the two reasons a delete matched no row: it re-reads the
event; if it is gone, a concurrent delete won and `204` is the honest answer; if it is
still there, a booking is holding it and `409` is returned (`events/service.ts`,
`remove`).

### 8.8 `POST /api/events/:id/add-seats`

| | |
| --- | --- |
| Auth | Bearer |
| Role | The event's owner or an `ADMIN` |
| Success | `200 OK` |

Adds inventory. Both counters move together in one Prisma `UPDATE`
(`seatsTotal: { increment: seats }`, `seatsAvailable: { increment: seats }`), so the
`seats_available <= seats_total` CHECK always sees one consistent row
(`apps/api/src/events/repository.ts`, `addSeats`; D13's single-writer rule).

Request body:

| Field | Type | Rule |
| --- | --- | --- |
| `seats` | integer | 1–10000 (`MAX_SEATS_PER_REQUEST` in `validation.ts`) |

```json
{ "seats": 10 }
```

`200` response is the full updated event. For `GP-PINK-CITY-LIT` (300/300), the
response's counters are `seatsTotal: 310`, `seatsAvailable: 310`.

| Status | Code | Condition |
| --- | --- | --- |
| 200 | — | Seats added |
| 400 | `VALIDATION` | `seats` missing, not an integer, < 1, or > 10000; or a body that is not an object |
| 401 | `NOT_AUTHENTICATED` | No or invalid token |
| 403 | `FORBIDDEN` | Not the owner and not an `ADMIN` |
| 404 | `NOT_FOUND` | No such event, **or** `:id` is not a UUID shape — both `"No such event."`, the shape refused before the store |
| 500 | `INTERNAL_ERROR` | Unexpected failure |

Check order: auth → id shape (`404`) → load event / ownership (`404`, then `403`) →
body validation → write.

## 9. Booking endpoints

Routes: `apps/api/src/bookings/routes.ts`. Validation: `validation.ts`. Service:
`service.ts`. The two writes are raw SQL in `booking.sql.ts`.
Repository: `repository.ts`.

The Neon HTTP adapter has no interactive transactions, so both inventory mutations are
single statements (D13). A booking row also carries an optional `idempotency_key`,
unique per user:

```sql
-- 20261213134410_add_booking_idempotency_key
ALTER TABLE "bookings" ADD COLUMN "idempotency_key" TEXT;
CREATE UNIQUE INDEX "bookings_user_id_idempotency_key_key"
  ON "bookings"("user_id", "idempotency_key");
```

The column is nullable and Postgres treats nulls as distinct in a unique index, so a
keyless booking never collides with another keyless booking and no backfill was
needed. The key is unique per user, never globally: two customers may pick the same
opaque string.

The booking statement is:

```sql
WITH picked AS (
  UPDATE events
     SET seats_available = seats_available - $tickets
   WHERE id = $eventId::uuid
     AND starts_at > $now
     AND seats_available >= $tickets
  RETURNING id, code, price_paise
), taken AS (
  INSERT INTO bookings
         (id, event_id, user_id, tickets, total_paise, status, booked_at, idempotency_key)
  SELECT gen_random_uuid(), picked.id, $userId::uuid, $tickets,
         picked.price_paise * $tickets, 'confirmed', $now, $idempotencyKey::text
    FROM picked
  RETURNING id, event_id, user_id, tickets, total_paise, status, booked_at, cancelled_at
)
SELECT taken.id, taken.event_id, picked.code, taken.user_id, taken.tickets,
       taken.total_paise, taken.status, taken.booked_at, taken.cancelled_at
  FROM taken JOIN picked ON picked.id = taken.event_id
```

The conditional `UPDATE ... WHERE seats_available >= $tickets RETURNING` is the
oversell guard: two concurrent buyers cannot both see the same seat. Zero rows means
"not bookable", which becomes one `409`. The price is snapshotted in the same
statement, so a later price change cannot rewrite a completed purchase. When a key is
present it rides in the same INSERT, so the unique index refuses a concurrent
duplicate inside the one statement — and because it is one statement, the loser's
seat decrement is rolled back with the refused insert.

### 9.1 `POST /api/events/:id/book`

| | |
| --- | --- |
| Auth | Bearer |
| Role | Any signed-in user (USER, ORGANIZER or ADMIN) |
| Rate limit | 20 per 60 s per user, checked after authentication; a replayed key spends none |
| Idempotency | Optional `Idempotency-Key` header, 8–255 characters |
| Cache-Control | none: the route sets no directive, and it is bearer-only (§2.5) |
| Success | `201 Created` |

Request body:

| Field | Type | Rule |
| --- | --- | --- |
| `tickets` | integer | 1–10 (`MAX_TICKETS_PER_BOOKING` in `lib/tickets.ts`) |

```json
{ "tickets": 2 }
```

Example: two seats for `GP-PINK-CITY-LIT` (₹2,499 per seat).

```http
POST /api/events/cc28b014-fc5d-4aeb-ac9e-dfb495c51e66/book
Authorization: Bearer <jwt>
Content-Type: application/json

{ "tickets": 2 }
```

`201` response (the id and time are generated per request; the price-derived fields
come from the seeded event):

```json
{
  "id": "<uuid>",
  "eventId": "cc28b014-fc5d-4aeb-ac9e-dfb495c51e66",
  "eventCode": "GP-PINK-CITY-LIT",
  "userId": "995cd0ad-5283-406e-8ed3-cfe8952ac1b7",
  "tickets": 2,
  "totalPaise": 499800,
  "status": "confirmed",
  "bookedAt": "<timestamp>",
  "cancelledAt": null
}
```

The response is the booking itself, not a page and not the event. It deliberately does
not include a nested `event`; use `GET /api/bookings/me` for that shape.

#### The `Idempotency-Key` header

A client that may retry a booking sends a key with the first attempt. The header is
optional, and its absence is exactly the behaviour above.

| | |
| --- | --- |
| Header | `Idempotency-Key` |
| Required | No |
| Rule | 8 to 255 characters — `value.length >= 8 && value.length <= 255` (`apps/api/src/bookings/validation.ts`, `isIdempotencyKey`) |
| Scope | `(user_id, key)`: one key per caller, not global |
| Storage | The booking row's nullable `idempotency_key` column, unique per user (§9) |

A malformed key — present, but shorter than 8 or longer than 255 characters — is
refused rather than ignored, because ignoring it is what would double-book:

```http
HTTP/2 400
Content-Type: application/json; charset=utf-8

{"error":{"code":"VALIDATION","message":"The Idempotency-Key header must be 8–255 characters.","fields":{"idempotencyKey":"must be 8–255 characters"}}}
```

The rule is a length rule, not a character-set rule: any characters are accepted
within those bounds. The key is judged before the ticket count, so a request carrying
both a short key and `tickets: 0` answers the key.

**A replay.** A request whose key already has a booking for this caller does not run
the statement at all. It answers `201` with the booking the key already made, plus one
header:

```http
HTTP/2 201
Idempotent-Replay: true
Content-Type: application/json; charset=utf-8
```

The body is the same booking object as the first `201` — same `id`, `eventId`,
`eventCode`, `tickets`, `totalPaise` and `bookedAt` — with the row's current `status`
and `cancelledAt`. Anything else would be a second answer to the same request.

Because the row is re-read rather than replayed from a stored response, replaying a
key whose booking has since been cancelled returns the cancelled booking.
`Idempotent-Replay` is set only on a replay; a first attempt that created a booking
looks exactly like the response above without it.

A replay spends **no** booking rate-limit budget. The replay read is mounted ahead of
the per-user limiter (`apps/api/src/bookings/routes.ts`, `bookGuards`), which is the
point of the key: a retry must be free as well as safe. A first attempt is charged
exactly like a keyless booking. A request with a malformed key is charged before it is
refused, because it was still an attempt.

**The race.** Two retries can both miss the pre-charge read and both run the
statement. The unique index lets exactly one insert win; the loser gets SQLSTATE
`23505` (or Prisma `P2002` client-side), is re-read by key, and answers `201` with the
winner's booking and `Idempotent-Replay: true` — never a `500`. Its seat decrement is
rolled back with its refused insert, because the decrement and the insert are one
statement. One booking row exists and the seats moved once. The losing request has
already spent its own attempt, since its budget was charged before the insert; only a
replay served by the lookup is free.

The key is scoped to the caller and the key alone, not to the request body or to the
event id in the path: the replay read happens before the event is looked at, so
reusing a key on a different event returns the booking that key already made. A client
that wants a second booking must send a second key.

| Status | Code | Condition |
| --- | --- | --- |
| 201 | — | Seats taken and booking written; or a replay returned the booking its key already made (`Idempotent-Replay: true`, no seats moved, no budget spent) |
| 400 | `VALIDATION` | The `Idempotency-Key` header is present but shorter than 8 or longer than 255 characters; `fields.idempotencyKey` names the rule. The attempt was charged before the refusal |
| 400 | `TICKET_INVALID_COUNT` | `tickets` missing, not an integer, or < 1; also a body that is not a JSON object |
| 400 | `TICKET_LIMIT` | `tickets > 10` |
| 401 | `NOT_AUTHENTICATED` | No or invalid token; the replay lookup and the limiter are downstream, so this spends no budget |
| 409 | `EVENT_NOT_BOOKABLE` | The CTE matched no row: unknown event, an event id that is not a UUID shape, an event that has already started, a sold-out event, or not enough remaining seats. One code and message (`"This event is not bookable."`) for all of them, so the endpoint cannot be used to probe which ids exist or how full an event is |
| 429 | `RATE_LIMITED` | The caller's 20 attempts are spent; the booking statement never runs |
| 500 | `INTERNAL_ERROR` | Unexpected failure |

Check order: auth → idempotency replay → rate limit → idempotency-key shape → ticket
validation → event id shape → single statement. The replay lookup runs before the
charge and before any body validation, so a replay is never refused for a ticket count
it is not going to use. A malformed key falls through the lookup (it cannot be a
replay), is charged, and is refused before the ticket count. Ticket validation comes
before the event lookup, so a request with both an invalid count and a bad event id is
`400 TICKET_*`, not `409`. A non-UUID `:id` is turned into `EVENT_NOT_BOOKABLE` before
it can reach Postgres (`service.ts`, `uuidOr`) — unless the request was a replay, which
never reads the id at all.

### 9.2 `POST /api/bookings/:id/cancel`

| | |
| --- | --- |
| Auth | Bearer |
| Role | The booking's owner only — an `ADMIN` has no override |
| Cache-Control | none: the route sets no directive, and it is bearer-only (§2.5) |
| Success | `200 OK` |

Cancels a confirmed booking and restores its seats in one statement:

```sql
WITH revoked AS (
  UPDATE bookings
     SET status = 'cancelled', cancelled_at = $now
   WHERE id = $bookingId::uuid
     AND user_id = $userId::uuid
     AND status = 'confirmed'
     AND EXISTS (
       SELECT 1 FROM events
        WHERE events.id = bookings.event_id AND events.starts_at > $now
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

Every rule is a predicate in that statement: the booking belongs to the caller, it is
still `confirmed`, and its event has not started. No row means "not cancellable".

```http
POST /api/bookings/c3f53b21-1d47-4c65-ab40-298827ac1b61/cancel
Authorization: Bearer <jwt>
```

A real `200` response (this booking of `GP-PINK-CITY-LIT` was created and cancelled on
the deployed database):

```json
{
  "id": "c3f53b21-1d47-4c65-ab40-298827ac1b61",
  "eventId": "cc28b014-fc5d-4aeb-ac9e-dfb495c51e66",
  "eventCode": "GP-PINK-CITY-LIT",
  "userId": "995cd0ad-5283-406e-8ed3-cfe8952ac1b7",
  "tickets": 1,
  "totalPaise": 249900,
  "status": "cancelled",
  "bookedAt": "2026-12-12T14:58:19.380Z",
  "cancelledAt": "2026-12-12T14:58:21.395Z"
}
```

| Status | Code | Condition |
| --- | --- | --- |
| 200 | — | Cancelled; seats restored |
| 401 | `NOT_AUTHENTICATED` | No or invalid token |
| 409 | `NOT_CANCELLABLE` | No row matched: unknown booking id, a non-UUID id, somebody else's booking, a booking already cancelled, or an event that has already started. One code and message (`"This booking cannot be cancelled."`) for all of them |
| 500 | `INTERNAL_ERROR` | Unexpected failure |

There is no idempotent second cancel: cancelling twice returns `409`. There is no
"cancel restores a sold-out event" special case — the seat increment always runs in the
same statement as the status change, so a crash cannot lose seats.

### 9.3 `GET /api/bookings/me`

| | |
| --- | --- |
| Auth | Bearer |
| Role | Any signed-in user |
| Query | `page`, `pageSize` |
| Cache-Control | none: bearer-only, and not reusable by a shared cache (§2.5) |
| Success | `200 OK` |

The caller's bookings, newest first, each with enough event data to render without a
second request. Cancelled bookings are included; `total` counts them too
(`countByUser` has no status filter).

```http
GET /api/bookings/me?pageSize=2
Authorization: Bearer <jwt>
```

A real `200` response, captured from the deployed database:

```json
{
  "data": [
    {
      "id": "998b613f-a401-45ff-92fe-13982e1e6bcd",
      "eventId": "bfdc84a7-27bf-4a0f-8b23-682bdda5f5e2",
      "eventCode": "GP-NEON-NIGHTS",
      "userId": "995cd0ad-5283-406e-8ed3-cfe8952ac1b7",
      "tickets": 1,
      "totalPaise": 149900,
      "status": "cancelled",
      "bookedAt": "2026-12-12T15:31:00.470Z",
      "cancelledAt": "2026-12-12T15:33:15.699Z",
      "event": {
        "code": "GP-NEON-NIGHTS",
        "name": "Neon Nights: Synthwave Live",
        "venue": "Jawahar Kala Kendra, Jaipur",
        "city": "Jaipur",
        "category": "concert",
        "startsAt": "2027-02-14T13:30:00.000Z",
        "imageUrl": "https://images.unsplash.com/photo-1501386761578-eac5c94b800a?auto=format&fit=crop&w=1200&q=70"
      }
    }
  ],
  "meta": { "page": 1, "pageSize": 2, "total": 4 }
}
```

| Status | Code | Condition |
| --- | --- | --- |
| 200 | — | Page returned, including an empty page |
| 401 | `NOT_AUTHENTICATED` | No or invalid token |
| 500 | `INTERNAL_ERROR` | Unexpected failure |

Pagination behaviour is §2.3; a page past the end returns the last page, and an empty
account reports `page: 1`, `total: 0`.

## 10. System endpoints

### 10.1 `GET /api/health`

| | |
| --- | --- |
| Auth | Public |
| Success | `200 OK` when the database answers; `503` otherwise |
| Source | `apps/api/src/routes/health.ts` |

Runs `SELECT 1` one or more times and reports the timing. This endpoint does not need
`JWT_SECRET`, and it uses its own body shape rather than the error envelope.

Query parameter:

| Parameter | Default | Behaviour |
| --- | --- | --- |
| `queries` | 1 | Parsed with `parseInt` and clamped to 1–5; a non-numeric value becomes 1. `steps` then has this many entries |

Deployed response (captured; `steps` are per-probe milliseconds):

```json
{
  "ok": true,
  "db": "ok",
  "ms": 36,
  "queries": 2,
  "steps": [29, 7],
  "colo": "SIN"
}
```

| Field | Type | Meaning |
| --- | --- | --- |
| `ok` | boolean | `true` only when every probe succeeded |
| `db` | string | `"ok"`, `"unreachable"`, or `"unconfigured"` |
| `ms` | integer | Total wall time of the probes |
| `queries` | integer | Number of probes actually run |
| `steps` | integer[] | Per-probe durations; may be partial when a later probe fails |
| `colo` | string | Cloudflare colo code, present only when the runtime exposes it |

Failure shapes:

```json
{ "ok": false, "db": "unconfigured" }
```

```json
{ "ok": false, "db": "unreachable", "steps": [12] }
```

`unconfigured` means `createApp` was built with no `DATABASE_URL`, so no Prisma client
exists; it has no `ms`, `queries` or `steps`. `unreachable` means a probe threw. Both
are `503`. The endpoint is also the placement diagnostic: comparing `ms`/`steps` across
requests shows whether the Worker is near Neon (`placement.mode: "smart"`).

### 10.2 `GET /api/geo`

| | |
| --- | --- |
| Auth | Public |
| Success | `200 OK`, always |
| Source | `apps/api/src/geo/routes.ts`, `apps/api/src/geo/visitorHeaders.ts`, `apps/api/src/worker.ts` |

Reports the Worker's view of the visitor's location from Cloudflare's headers. It reads
no database, no session and no clock, so it keeps answering when the rest of the API
cannot. The three fields are always present; an unknown value is `null`, never `""`.

Header contract (read case-insensitively through `req.header`):

| Header | Source | Populated when |
| --- | --- | --- |
| `cf-ipcity` | `request.cf.city` (forwarded by `worker.ts`) or Cloudflare's managed header | The Worker can see `cf.city`, or the zone's "Add visitor location headers" is on |
| `cf-region` | `request.cf.region` (forwarded by `worker.ts`) or Cloudflare's managed header | Same |
| `cf-ipcountry` | Cloudflare's default header | On every Cloudflare request; this Worker does not forward it from `request.cf` |

Why header-only: the `node:http` bridge flattens the request into a header map before
Express sees it, so `req.cf` is not available inside the route. The Worker therefore
reads `request.cf` before the bridge and clones the request with `cf-ipcity` and
`cf-region` added (`worker.ts`, `forwardVisitor`). Two invariants in `visitorHeaders`:
nothing is invented from a missing, blank or whitespace-only field, and a header
Cloudflare already sent is never overwritten. On `*.workers.dev` there is no zone, so
the forwarding is what makes `city`/`region` non-null; the managed transform is a
nicety, not a requirement (D33).

The route reads exactly those three header names. It does not read
`X-Vercel-IP-City`, `X-Forwarded-For`, `CF-Connecting-IP` or any other addressing
header: there is no such lookup in `geo/routes.ts`, so a host that does not send the
Cloudflare names gets three nulls regardless of what else it sends. The deployed host
is a Cloudflare Worker (`worker.ts`); the only other entry point in `apps/api/src` is
the plain-Node `server.ts`. There is no `vercel.ts` file in the tree. `createApp` is the
seam that would allow another host without touching the routes.

Deployed response from Jaipur:

```json
{ "city": "Jaipur", "region": "Rajasthan", "country": "IN" }
```

Response with no visitor information:

```json
{ "city": null, "region": null, "country": null }
```

Properties:

- Status is `200` even with three nulls: "this deployment does not know" is ordinary
  traffic, not an error.
- `Cache-Control: private, max-age=60` — one visitor's location must not be served to
  another by a shared cache, while a page load's repeated calls are absorbed.
- No IP header is read, logged or echoed; only the three fields leave the Worker.

## 11. Error catalogue

### 11.1 The envelope

```json
{ "error": { "code": "<CODE>", "message": "<human sentence>", "fields": { "<field>": "<reason>" } } }
```

`fields` is omitted unless the path attached a field map. The mapper is
`respondWithError` in `apps/api/src/app.ts`; domain errors are `DomainError` in
`apps/api/src/lib/errors.ts`.

### 11.2 Every code the API can return

| Code | HTTP | Fires when | Message |
| --- | --- | --- | --- |
| `VALIDATION` | 400 | A body or query field fails its rule: missing, blank or malformed email, short password, non-object body, empty update, bad category, unparseable date, inverted range, add-seats out of range | Field-specific, e.g. `"venue is required."`, `"Email is not valid."`, `"No updatable fields were provided."`, `"category must be one of …"`; `fields` names the offender |
| `VALIDATION` | 400 | The JSON body cannot be parsed | `"The request body could not be read."` |
| `VALIDATION` | 413 | The body exceeds 256 kB | `"The request body is too large."` |
| `VALIDATION` | 400 | The `Idempotency-Key` header is present but shorter than 8 or longer than 255 characters | `"The Idempotency-Key header must be 8–255 characters."`; `fields.idempotencyKey: "must be 8–255 characters"` (§9.1) |
| `TICKET_INVALID_COUNT` | 400 | Booking body is not an object, or `tickets` is not an integer ≥ 1 | `"Tickets must be a whole number of at least 1."`; `fields.tickets: "must be an integer >= 1"` |
| `TICKET_LIMIT` | 400 | `tickets > 10` | `"You can book at most 10 tickets in one booking."`; `fields.tickets: "must be <= 10"` |
| `EVENT_CODE_INVALID` | 400 | `code` is not text, or does not match `^[A-Z0-9-]{4,32}$` after trimming/uppercasing | `"Event code must be text."` or `"Event code must be 4 to 32 characters using letters, digits or hyphens."`; `fields.code` |
| `EVENT_CODE_TAKEN` | 409 | Create or update loses to the unique code index | `"That event code is already in use."`; `fields.code: "is already taken"` |
| `EVENT_NOT_BOOKABLE` | 409 | The booking statement matched no row: unknown/non-UUID event id, event already started, sold out, or fewer than `tickets` seats left | `"This event is not bookable."` |
| `EVENT_HAS_BOOKINGS` | 409 | Delete is refused because at least one booking (confirmed or cancelled) references the event | `"This event has bookings and cannot be deleted."` |
| `NOT_CANCELLABLE` | 409 | The cancel statement matched no row: unknown/non-UUID booking id, not the owner, already cancelled, or event already started | `"This booking cannot be cancelled."` |
| `NOT_FOUND` | 404 | Any event route — by-id read, update, delete or add-seats — names an event that does not exist, **or** an `:id` that is not a UUID shape (refused before the store) | `"No such event."` |
| `NOT_FOUND` | 404 | No route matched, including a known path with an unsupported method | `"No such route."` |
| `FORBIDDEN` | 403 | A valid token lacks the required role or ownership | Role gate: `"You do not have access to this resource."`; ownership: `"You do not have access to this event."` |
| `NOT_AUTHENTICATED` | 401 | Missing, malformed, expired or badly signed bearer token; or `become-organizer` for a user row that no longer exists | `"Your session is not valid. Sign in again."` |
| `EMAIL_TAKEN` | 409 | Registration email already exists, compared after trim/lowercase | `"That email is already registered."`; `fields.email: "is already registered"` |
| `INVALID_CREDENTIALS` | 401 | Unknown email, a malformed (non-blank) email, or wrong password at login | `"Invalid email or password."` |
| `RATE_LIMITED` | 429 | The register, login or booking budget is spent | Route-specific §4; `Retry-After: 60` |
| `INTERNAL_ERROR` | 500 | Anything unmapped, including a database driver failure | `"Something went wrong. Try again."` — never the underlying error text, because driver errors can embed the connection string |

### 11.3 Codes removed in phase 10

Two codes used to be declared in `apps/api/src/lib/errors.ts` with nothing able to
raise them, and both were removed in `dc9bf6e`:

- `SEATS_INSUFFICIENT` was thrown only by `assertValidTicketCount`, a helper in
  `apps/api/src/lib/tickets.ts` that no route or service imported. The live booking
  path validates the count in `bookings/validation.ts` and lets the SQL statement own
  availability, so the code could never reach a client. The helper and its 23 specs
  were deleted rather than left as a second, unreachable copy of the same rules; the
  live rule is pinned in `bookingValidation.test.ts` and `bookingRoutes.test.ts`.
- `EVENT_PAST` was never constructed. A past event is `409 EVENT_NOT_BOOKABLE` from
  the booking statement's `starts_at > $now` predicate; there is no separate
  "event has started" error.

The `ErrorCode` union now holds only codes the code can raise. §11.2 remains the
complete list of responses; it also includes `INTERNAL_ERROR`, which the error mapper
produces rather than a `DomainError`.

One dead branch remains in code: `apps/api/src/lib/password.ts` has an
empty-password `VALIDATION` branch the register path cannot reach, because
`assertPasswordStrength` rejects anything shorter than eight characters first. It is
unreachable defensive code, not a response a client can observe.

### 11.4 Malformed event ids are refused before the store

Every event route refuses an `:id` that is not a UUID shape before it touches
Postgres, and answers the resource's existing `404 NOT_FOUND`:

```http
PUT /api/events/not-a-uuid HTTP/2
Authorization: Bearer <valid token>
Content-Type: application/json

{ "name": "x" }
```

```http
HTTP/2 404
{"error":{"code":"NOT_FOUND","message":"No such event."}}
```

`GET /api/events/:id` has behaved this way since the phase-9 follow-up (D32);
`PUT`, `DELETE` and `add-seats` did not, so a non-UUID reached the driver as a `uuid`
parameter and the cast error became `500 INTERNAL_ERROR`. Phase 10 closed the gap:
the shape is refused in `requireMutableEvent` (`apps/api/src/events/service.ts`, one
shared `assertEventId` for all four event paths), so the repository is never asked
about an id it could not have stored. The guard is `619c5a2`; the shared helper is
`a061c83`. The specs assert `findByIdCalls === 0`, not only the status, because the
fake would otherwise answer `null` and hide the driver difference.

The bookings routes are unchanged and deliberately different: `POST
/api/events/:id/book` answers `409 EVENT_NOT_BOOKABLE` and `POST
/api/bookings/:id/cancel` answers `409 NOT_CANCELLABLE` for a malformed id — one
refusal code per endpoint, so a caller cannot tell a bad id from a full event or an
already-cancelled booking (phase 6, D32).

### 11.5 Check order and status-code prediction

For any request, apply these in order:

1. **Body parse** (before routing): malformed JSON → `400 VALIDATION`; over 256 kB →
   `413 VALIDATION`.
2. **Route exists and is mounted**: otherwise `404 NOT_FOUND` `"No such route."`
   (auth, event and booking routes are not mounted without a database and signing
   secret).
3. **Authentication** (Bearer routes): failure → `401 NOT_AUTHENTICATED`.
4. **Idempotent replay** (`POST /api/events/:id/book` only): a well-formed
   `Idempotency-Key` already used by this caller answers `201` with the original
   booking and `Idempotent-Replay: true`, before the budget is charged (§9.1).
5. **Rate limit**: register/login before validation; booking after authentication
   and after the replay lookup. Spent → `429 RATE_LIMITED`.
6. **Role** (`POST /api/events` only): `USER` → `403 FORBIDDEN`.
7. **Id shape and ownership** (`PUT`, `DELETE`, `add-seats`): a non-UUID `:id` is
   `404` before any query; missing → `404`; not owner/admin → `403`.
8. **Validation** → `400` with the specific code or `VALIDATION`. On booking the
   `Idempotency-Key` shape is judged before `tickets` (§9.1).
9. **Domain conflict** → `404` or `409` (`EVENT_CODE_TAKEN`, `EVENT_HAS_BOOKINGS`,
   `EVENT_NOT_BOOKABLE`, `NOT_CANCELLABLE`).
10. **Unexpected** → `500 INTERNAL_ERROR`.

The exceptions are the dedicated health (`200`/`503`, own body) and geo (`200`, always)
endpoints, and `POST /api/auth/register`/`login`, whose limiter runs before validation
by design (§4).

## 12. Additions beyond the brief

The brief asks for the auth pair, event CRUD, the list/search, booking and
cancellation. Four things go beyond it and are called out here rather than presented as
required:

| Addition | Decision | Purpose |
| --- | --- | --- |
| `GET /api/events/mine` | D18 | The organizer console needs the caller's own events, past included, with page metadata. Public list reads are upcoming-only, so this cannot be a filter on them. An `ADMIN` gets the whole catalogue with `organizerEmail` because an admin may edit any event (D11) |
| `GET /api/events/:id` | D32 | The event page owns the booking form and must not have to page the catalogue to find one event. Public, includes past and sold-out rows, uses the shared `404 NOT_FOUND` |
| `?city=` on `GET /api/events` and `/api/events/search` | D33 | The city is a column, not a client-side decoration; filtering server-side means the dashboard cannot advertise a city the API cannot serve. Case-insensitive exact match, composes with every other filter |
| `GET /api/geo` | D33 | Lets the dashboard offer "events near you" from Cloudflare's visitor headers. Header-only and dependency-free, so it answers even when the database is down |

The event and booking payloads also carry fields the brief did not name — `city` on an
event and a nested `event` on a booking — for the same reason: they are data the UI
filters and renders, not decoration.

The ownership model itself is also an addition in spirit: the brief says event writes
are "Admin only", while Gatepass implements D11 (owner or platform `ADMIN`). The
endpoint table in §6 reflects the code; the rationale is in `docs/PLAN.md` and the
README.

## 13. Source map

| Behaviour | File |
| --- | --- |
| App assembly, mount order, JSON cap, 404 fallback, error envelope, 500 policy | `apps/api/src/app.ts` |
| JWT sign/verify, claims, 24-hour lifetime | `apps/api/src/lib/tokens.ts` |
| Bearer parsing, 401/403 guards, `requireRole` | `apps/api/src/auth/guard.ts` |
| Register/login/become-organizer steps | `apps/api/src/auth/service.ts`, `apps/api/src/auth/routes.ts` |
| Email normalisation and format, password length | `apps/api/src/auth/credentials.ts` |
| PBKDF2 record and verification | `apps/api/src/lib/password.ts` |
| Pagination defaults, clamping, page windows | `apps/api/src/lib/pagination.ts` |
| Event routes and mount points | `apps/api/src/events/routes.ts` |
| Event body/query validation, limits | `apps/api/src/events/validation.ts` |
| Ownership, listing, create/update/delete rules, 404 helper, uuid-shape guard | `apps/api/src/events/service.ts` |
| Event filters and LIKE escaping | `apps/api/src/events/filter.ts` |
| City derivation, 80-character column rule | `apps/api/src/events/city.ts` |
| Event row mapping and admin join | `apps/api/src/events/repository.ts` |
| Booking routes, per-user limiter | `apps/api/src/bookings/routes.ts` |
| Ticket validation, booking query parsing | `apps/api/src/bookings/validation.ts` |
| Per-booking ticket cap | `apps/api/src/lib/tickets.ts` |
| Book/cancel page assembly, collapsed 409s | `apps/api/src/bookings/service.ts` |
| Atomic book/cancel SQL | `apps/api/src/bookings/booking.sql.ts` |
| Booking list query with event include | `apps/api/src/bookings/repository.ts` |
| `Idempotency-Key` rule, replay guard and the 201 replay | `apps/api/src/bookings/validation.ts`, `apps/api/src/bookings/routes.ts`, `apps/api/src/bookings/service.ts` |
| Replay read by `(user_id, key)`, and the key inside the booking INSERT | `apps/api/src/bookings/booking.sql.ts` |
| Idempotency column and unique index | `apps/api/prisma/migrations/20261213134410_add_booking_idempotency_key/migration.sql` |
| One-wait page read: total and page together, clamp on arrival | `apps/api/src/events/service.ts`, `apps/api/src/bookings/service.ts`, `apps/api/src/lib/pagination.ts` |
| Public/private cache directives, normalised cache key, cache read and write | `apps/api/src/lib/httpCache.ts`, `apps/api/src/events/routes.ts` |
| One JSON log line per request, no request data spread into it | `apps/api/src/lib/requestLog.ts` |
| Fixed-window limiter and 429 response | `apps/api/src/lib/rateLimit.ts`, `apps/api/src/lib/postgresRateLimiter.ts` |
| Atomic window counter | `apps/api/src/lib/rateLimitCounter.ts` |
| Health probe | `apps/api/src/routes/health.ts` |
| Geo headers, forwarding, cache policy | `apps/api/src/geo/routes.ts`, `apps/api/src/geo/visitorHeaders.ts`, `apps/api/src/worker.ts` |
| Prisma error translation (`23505`, `23001`, `P2002`, `P2003`, `P2014`, `P2025`) | `apps/api/src/lib/prismaErrors.ts` |
| UUID shape check | `apps/api/src/lib/uuid.ts` |
| Seed catalogue values and demo accounts | `scripts/seed.mjs` |
| Decisions D1–D33 | `docs/PLAN.md` §1 |
