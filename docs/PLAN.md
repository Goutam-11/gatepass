# Gatepass — Design Blueprint

**Gatepass** is a full-stack event ticket booking system: organizers publish events, customers find them by name, venue, category, date or price, book a whole number of seats, and cancel before the event starts — with seat inventory that never oversells.

Built for the **Incubyte Software Craftsperson Apprentice assessment** (`Event Ticket Booking System`, TDD Kata). The assessment grades process as hard as features: TDD commit history, clean code, transparent AI usage, and reviewer-reproducible setup. This document is the contract; changes arrive as PRs against `main`, never as chat decisions.

---

## 1. Decision table

| # | Decision | Choice |
| --- | --- | --- |
| D1 | API host | **Cloudflare Workers**, Express 5 through the `node:http` compatibility layer (`createServer` + `httpServerHandler`) |
| D2 | SPA host | **Same Worker** via Static Assets (`assets.directory`), one origin, no CORS |
| D3 | Portability seam | API is a `createApp(): Express` factory with zero platform imports; thin adapters `worker.ts`, `server.ts`, `vercel.ts` |
| D4 | Persistence | **Prisma 7.10.1 pinned**, generator `provider = "prisma-client"` + `runtime = "workerd"` + `output = ../src/generated/prisma`; `@prisma/adapter-neon@7.10.1` using **`PrismaNeonHttp`** (stateless HTTP — `PrismaNeon`'s WebSocket pool cannot outlive a request in Workers) |
| D5 | Database | **Neon Free**, one project: the **pooled** (`-pooler`) URL is the Worker secret; the **direct** URL is used only by `prisma migrate` via `prisma.config.ts`; integration tests run on a dedicated `test` branch and truncate between tests |
| D6 | Test boundary | Vitest; service unit tests against **faked repositories**; thin integration suite on the `test` branch |
| D7 | Auth | Single JWT access token, 24 h, `Authorization: Bearer`, persisted in `localStorage`, signed with `jose`. Amended (phase 11): login also runs one PBKDF2 derivation against a fixed dummy record when the email is unknown, so an unknown account and a wrong password cost the same work; the response is unchanged (`401 INVALID_CREDENTIALS`, byte-identical), because the point is to remove a timing side channel, not to add an answer |
| D8 | Password hashing | **PBKDF2-SHA256 via WebCrypto `deriveBits`, 100 000 iterations** (the `workerd` ceiling — it rejects 600 000 with `NotSupportedError`), 16-byte salt, self-describing record so the count can be raised later |
| D9 | Roles | `USER`, `ORGANIZER`, `ADMIN` — `ADMIN` is platform-wide, `ORGANIZER` is scoped to owned events |
| D10 | Becoming an organizer | Register as `USER`, then `POST /api/auth/become-organizer` (idempotent; `USER → ORGANIZER`) |
| D11 | Ownership | Owner **or** platform `ADMIN` may mutate an event; everyone else `403` |
| D12 | Event code | Supplied by the organizer on create, normalized `trim → uppercase`, `^[A-Z0-9-]{4,32}$`, **globally `UNIQUE`**, `409` on conflict |
| D13 | Seat inventory | `seats_total` + `seats_available` counter; every mutation is **one atomic SQL statement** with a conditional `UPDATE … WHERE seats_available >= n RETURNING` Amended (phase 12): a booking may carry an `Idempotency-Key`; a retry with the same key is answered from `bookings.(user_id, idempotency_key)` — 201, `Idempotent-Replay: true`, inventory untouched — and two simultaneous retries race on the unique index, the loser re-reading the winner's row instead of surfacing a 500 |
| D14 | Money | Integer **paise** + `currency` (`INR`); never floating point |
| D15 | Time | `timestamptz` stored UTC, ISO-8601 on the wire, rendered in `Asia/Kolkata` |
| D16 | Category | Postgres enum: `concert`, `conference`, `sports`, `theatre`, `other` |
| D17 | Booking status | Enum `confirmed` / `cancelled` + `cancelled_at` nullable timestamp |
| D18 | API shape | Brief-exact URLs, plus `GET /api/events/mine` for organizers; `/api/events/search` **is** the list with a filter — one filter builder, one service, one `{ data, meta }` page envelope (amended in Phase 5) |
| D19 | Seed | Idempotent `npm run seed`: one admin, one organizer, nine future events across four cities (Jaipur ×6, Mumbai, Bengaluru, New Delhi). `npm run seed:reset` is the explicitly destructive catalogue replacement (deletes every event and booking first), for a database the API cannot clean because D31 refuses to delete a booked event |
| D20 | Frontend | Vite 8 + React 19 + TypeScript strict + Tailwind 4.3 (`@tailwindcss/vite`, CSS-first `@theme`), React Router 8, TanStack Query 5 |
| D21 | Interaction | Booking is a **modal with a ticket stepper**; filters are **debounced and URL-synced** |
| D22 | Visual direction | **“Box office.”** Cream paper (`#f7f1e5`), teal ink (`#1d4744`), one hot-pink stamp (`#d63b78`), periwinkle/orange/lime as category tints, cards cut like ticket stubs with a perforated tear. Bricolage Grotesque (display) + Instrument Sans (UI) + Kaushan Script (wordmark only), all self-hosted. Light theme only; a 248px rail with the wordmark bottom-left on desktop, a floating bottom nav under 1024px. Tokens are owned by the design pass and implemented once in `apps/web/src/styles.css`; `DESIGN.md` is the contract. Reference teardown, the two rejected directions and the palette deviations are in `decisions/phase-9-design.md` |
| D23 | Commit discipline | **Three commits per behaviour**: failing test (red) → implementation (green) → refactor |
| D24 | CI | GitHub Actions: typecheck + lint + unit tests + coverage; coverage report uploaded as an artifact |
| D25 | AI trail | Raw, unedited session exports in `prompts/`, one file per session, plus a README table mapping session → work, plus `Co-authored-by:` trailers |
| D26 | Repo | Fresh repo, npm workspaces: `apps/api`, `apps/web`, `packages/shared` |
| D27 | Git identity | `Goutam Kumar Sharma <159244984+Goutam-11@users.noreply.github.com>` |
| D28 | Pagination | Offset pagination: `page` (1-based) + `pageSize` (default 12, max 48), response envelope `{ data, meta: { page, pageSize, total } }`, both URL-synced. `pageSize` is 1–48 (unparseable or below 1 → 12, above 48 → 48); a page past the end clamps to the last page rather than 404 (amended in Phase 5) Amended (phase 12): the total and the requested page are read **together**, so a page view waits once; the clamp happens when the answers arrive and only a page past the end pays for a second read. The envelope and the clamping behaviour are unchanged |
| D29 | Rate limiting | Fixed window counted in **Postgres** (`rate_limit_windows`, single atomic upsert) behind a `RateLimiter` port: register `5/60 s` per IP, login `10/60 s` per IP. Was the Cloudflare binding, which counts per location and so cannot express a global budget; the adapter is kept, unwired Amended (phase 11): rows are pruned by a daily Workers Cron Trigger (03:17 UTC, `wrangler.jsonc` `triggers.crons` → a `scheduled()` handler in `apps/api/src/worker.ts`) that deletes windows older than 24 h — the prune the `window_start` index was built for. GitHub Actions and Neon `pg_cron` were both rejected: the first is a second scheduler for one statement, the second only runs while the compute is awake and a scale-to-zero Free compute misses runs Amended (phase 12): an idempotent replay is answered before the limiter is consulted, so a retry spends no budget; a malformed key is not a replay and is charged like any other refused attempt |
| D30 | Event photography | Organizer supplies `imageUrl` (https, ≤ 2048 chars); cards render it `object-cover` with a deterministic category-coloured placeholder when absent or broken. No upload pipeline in v1 |
| D31 | Event deletion | An event with **any** booking (confirmed or cancelled) cannot be deleted: `409 EVENT_HAS_BOOKINGS`. Enforced by the schema: `bookings_event_id_fkey` is `ON DELETE RESTRICT`, so the database refuses the delete and the adapter translates the refusal (`23001`, `23503`, `P2003`, `P2014`). A concurrent booking can never be cascaded away, because the constraint sees committed rows that a statement snapshot cannot |
| D32 | Single event read | Public `GET /api/events/:id` → one event or the resource's shared `404 NOT_FOUND` ("No such event."), past and sold-out events included; exists so the event page does not have to page the catalogue. No new error code: PUT and DELETE already pin `NOT_FOUND` for a missing event. Registered after `/search` and `/mine` so the `:id` parameter cannot shadow them. Amended (Phase 9 follow-up): an id that is not a uuid shape is the same 404 refused before the query, because a non-uuid reaches Postgres as a `uuid` cast error and becomes a 500. Amended (Phase 10): the same guard now covers `PUT`, `DELETE` and `add-seats`, so every event route refuses a malformed id before the store instead of answering that 500; the bookings routes keep their one refusal code each (D32, phase 6) |
| D33 | Multi-city | **The city is data, not decoration.** `events.city` is `VARCHAR(80) NOT NULL`, indexed with `starts_at`. It is derived from the venue's last comma-separated segment on create, and re-derived by any patch that moves the venue, unless the caller sends one (trimmed, ≤ 80); it is never a required field. `GET /api/events` and `/api/events/search` accept `?city=` as a case-insensitive **exact** match that composes with every other filter, empty meaning "no filter" — filtering server-side is the whole point of the column, because a client-side city list would advertise cities the API cannot serve. Migration `20261212171612_add_event_city` backfills existing rows from their venue; the seed states `Jaipur` explicitly, because the heuristic reads `Jaipur Convention Centre, Sitapura` as `Sitapura`. `GET /api/geo` (public) reports the Worker's view of the visitor's city/region/country from Cloudflare's `CF-IP*` headers, three nulls when they are absent. On `*.workers.dev` no zone can add those headers, so the Worker reads `request.cf` **before** the `node:http` bridge flattens the request and forwards `city`/`region` itself onto the cloned request as `cf-ipcity`/`cf-region`, never overwriting a header Cloudflare already sent and never inventing one from a blank field — the managed transform is a nicety again, not a requirement. The seed carries Mumbai, Bengaluru and New Delhi alongside the six Jaipur events, so every city the hero types has inventory behind it |
| D34 | Observability | One JSON line per request with a **fixed field set** — `ts`, `ray` (Cloudflare's `cf-ray`), `method`, `route` pattern, `status`, `ms`, and when present `code` and the actor's `id`/`role`. Writes, refusals and reads slower than 500 ms are always logged; only uneventful 2xx GETs are sampled. Nothing is spread from the request, so a body, a token or an email cannot reach a log by construction. The mount path is recorded on the request because Express restores `baseUrl` as an error unwinds — the reason a 401 once logged `/login` instead of `/api/auth/login` |
| D35 | Caching | Public catalogue reads answer `Cache-Control: public, s-maxage=30, stale-while-revalidate=60` and are served from the Worker's own Cache API (`caches.default`, per colo) on a hit. Per-user reads and every mutation answer `private, no-store`, set ahead of `authenticate` so a 401 cannot be stored either; any request carrying `Authorization` bypasses the cache rather than relying on `Vary`. `s-maxage` disables `stale-while-revalidate` per RFC 9111, so 30 s is the effective TTL and the second token is on the wire for proxies that honour it |

---

## 2. Platform constraints (verified 2026-12-11)

| Constraint | Value | Consequence |
| --- | --- | --- |
| Node | v24.18.0 | Local tooling, Vitest, Prisma CLI |
| npm | 12.2.0 | `pnpm` is broken here (corepack `EROFS`), so workspaces run on npm |
| Wrangler | 4.173.1 | `wrangler dev` runs real `workerd` locally |
| Express | 5.x | Boots in `workerd` via `node:http`; `nodejs_compat` + `nodejs_compat_v2` default from compat date `2026-08-04` |
| Workers CPU | **Free 10 ms**, Paid 30 s default / 5 min cap | **Workers Paid ($5/mo) is required.** PBKDF2 at 600k iterations alone exceeds 10 ms |
| Workers memory | 128 MB per isolate | No in-process caches of size; Prisma client must stay bundled-small |
| Static Assets | `assets.directory` + SPA fallback + `run_worker_first` for `/api/*` | One deploy serves both the SPA and the API |
| Neon Free | 100 projects, 10 branches/project, 100 CU-hours, 1 GB storage | Integration tests use **schema-per-run**, not branch-per-run |
| Prisma | `prisma@latest` is currently `8.0.0-rc.42`; `@prisma/client@latest` is `7.10.1` | **Pin everything to 7.10.1**; `@prisma/adapter-neon@7.10.1` matches |
| Docker / psql | Not installed | All DB work goes through Neon + Prisma CLI; no local Postgres |
| Prisma runtime | `runtime = "workerd"` is mandatory | Without it the client compiles query-compiler WASM at runtime and workerd rejects it (`Wasm code generation disallowed by embedder`) |
| Prisma transactions | `PrismaNeonHttp.startTransaction()` rejects | Interactive transactions are unavailable by design; D13's CTE statements are the only write path for inventory |
| Worker bundle (Phase 1) | **1.59 MB gzip**, 54 ms startup | Free-plan cap is 3 MB gzip; Prisma's `compilerBuild = "small"` is the lever if the bundle grows |
| Rate Limiting binding | native, wrangler ≥ 4.36, `period` ∈ {10, 60} s | Limits are approximate and enforced **per Cloudflare location**; strict global limits need a Durable Object |
| Sandbox DNS | `*.aws.neon.tech` does not resolve from this machine (public DoH does answer) | `prisma migrate` cannot run here; migrations are generated locally and applied where DNS resolves — CI, or Neon's HTTPS `/sql` endpoint with an explicit resolver |
| Query latency | Warm path **30–120 ms** when the Worker executes in the database's region (`?queries=5` reported steps of 6–52 ms); **569–2324 ms** when the same request executes in a distant colo (CDG → Singapore). Measured on the deployed Worker, so the cause is placement, not Prisma | `placement.mode = "smart"` co-locates the Worker with Neon; `/api/health` now returns `ms`, `steps` and `colo` so any regression is visible. Neon Free rejects `suspend_timeout_seconds` changes (HTTP 412), so the first query after idle still pays a compute wake — documented rather than hidden |
| Integration hosting | The local resolver cannot reach `*.aws.neon.tech`; MCP `run_sql` proves the branch is reachable server-side | Integration specs run in **CI against the `test` branch** (`br-restless-feather-bijfnvzm`), not on this machine; unit specs stay local. This amends D24's "unit only in CI" |
| WebCrypto PBKDF2 | **100 000 iteration ceiling** in `workerd` | OWASP's 600 000 is unreachable here (runtime throws at hashing time, never in Node). Record format embeds the count so an upgrade is additive; rate limiting carries the rest |
| Prisma unique violations | Arrive as Postgres **SQLSTATE `23505`**, not the documented `P2002` | Duplicate detection matches both codes structurally — `instanceof PrismaClientKnownRequestError` does not survive bundling either, and that combination produced a 500 on duplicate registration in production |
| Cloudflare Rate Limiting binding | Counts **per Cloudflare location** and never combines them: a probe proved it refuses (`[true,true,true,true,false,false,false,false]` on one key), yet 60 registrations spread across locations never tripped a 5/60 s budget. This client's requests were served from CDG and SIN within minutes (`cf-ray` vs `colo`) | Enforcement moved to an atomic Postgres counter so the budget is global. The binding is declared but not wired; it remains useful as a per-location edge layer, not as the app's guarantee |
| Error responses | A driver error can embed the connection string | The 500 handler never echoes `error.message`; detail goes to Worker logs only. `/api/health` and `/api/auth/*` are public |

---

## 3. Architecture

### 3.1 One app, three adapters

```
createApp(): Express          apps/api/src/app.ts      ← all routes, guards, error mapping
      │
      ├── worker.ts           imports "cloudflare:node" → httpServerHandler  (production)
      ├── server.ts           app.listen(PORT)                                (local node, Vercel fallback)
      └── vercel.ts           export default handler                          (unused unless hosting moves)
```

`app.ts` must never import `cloudflare:*`, `node:fs`, or anything platform-specific. This is what keeps the hosting decision a 20-line file.

### 3.2 Request sections

```
incoming request (same origin)
  → Static Assets: matches a file? → serve it (React bundle, CSS, images)
  → run_worker_first: "/api/*" → Express
      → request id + JSON body (256 kB cap) + CORS-less same-origin
      → auth guard (verify JWT → req.user)
      → role/ownership guard
      → validator (zod, shared with the web app)
      → service (clock injected, repository injected)
      → repository (Prisma typed queries, or raw SQL for booking)
      → error mapper (DomainError → { error: { code, message, fields? } })
```

### 3.3 Single-writer rule

`seats_available` is written in **exactly three statements**:

- `bookSeats` — decrements via a CTE that also inserts the booking, in `apps/api/src/bookings/booking.sql.ts`.
- `cancelBooking` — cancels via a CTE that also restores seats, in the same file.
- `addSeats` — in `apps/api/src/events/repository.ts`, one Prisma `update` with `seatsTotal: { increment: n }` and `seatsAvailable: { increment: n }`.

No other module issues `UPDATE events SET seats_available`. Event create sets both counters together; update cannot change `seatsTotal` at all (400, "use POST /api/events/:id/add-seats"), so inventory has one door. add-seats is typed rather than the raw `events/event.sql.ts` statement this section originally anticipated — a file Phase 5 did not need. One `UPDATE` still satisfies D13 and the CHECK constraint sees a single consistent row, while the typed client keeps row and date mapping; a raw path would hand-map `snake_case` rows and timestamp types, the class of fragility that produced the `23505` surprise in Phase 4. Any diff touching seat arithmetic outside those three statements is a review failure.

The event delete does not write seats and does not pre-check bookings: `bookings_event_id_fkey` is `ON DELETE RESTRICT` (D31), so the database refuses to delete a booked event and the adapter turns that refusal into `409 EVENT_HAS_BOOKINGS`. The constraint, not the application, is what makes a booking safe from a delete racing it.

### 3.4 Data flow (booking, the interesting one)

```
React modal  →  POST /api/events/:id/book { tickets: 2 }
             →  guard: valid JWT
             →  validate: integer, 1 ≤ tickets ≤ 10 (per-request cap), body shape
             →  bookSeats(eventId, userId, tickets, now)
                   single statement:
                   WITH updated AS (
                     UPDATE events
                        SET seats_available = seats_available - $tickets
                      WHERE id = $eventId
                        AND starts_at > $now
                        AND seats_available >= $tickets
                      RETURNING id, price_paise, currency
                   )
                   INSERT INTO bookings (id, event_id, user_id, tickets, total_paise, status, booked_at)
                   SELECT gen_random_uuid(), id, $userId, $tickets, price_paise * $tickets, 'confirmed', $now
                     FROM updated
                   RETURNING id, event_id, user_id, tickets, total_paise, status, booked_at
             →  0 rows  → 409 { code: "EVENT_NOT_BOOKABLE" } (past event or insufficient seats)
             →  1 row   → 201 booking
```

Postgres evaluates the `UPDATE … RETURNING` and the `INSERT … SELECT` in one statement, so there is no window where seats are decremented without a booking row. The same trick removes the need for interactive transactions — which the Neon HTTP driver cannot do reliably.

### 3.5 File layout

```
gatepass/
├── apps/api/
│   ├── prisma/schema.prisma
│   ├── src/
│   │   ├── app.ts  worker.ts  server.ts
│   │   ├── config/env.ts            zod-parsed environment
│   │   ├── lib/{clock,money,errors,ids,result}.ts
│   │   ├── db/{client.ts,sql.ts}
│   │   ├── auth/{routes,service,password,tokens,guards}.ts
│   │   ├── events/{routes,service,repository,validation,filter,city,types}.ts
│   │   ├── geo/routes.ts          D33: header-only visitor location
│   │   └── bookings/{routes,service,repository,booking.sql.ts}
│   └── tests/{unit,integration}/
├── apps/web/
│   └── src/{main.tsx,router.tsx,api/,features/,components/ui/,styles/tokens.css}
├── packages/shared/src/{dtos.ts,schemas.ts,errors.ts}
├── docs/{PLAN.md,test-report.md,SCREENSHOTS/}
├── prompts/
├── .github/workflows/ci.yml
├── wrangler.jsonc
├── tsconfig.base.json
└── package.json            (npm workspaces)
```

`wrangler.jsonc` essentials:

```jsonc
{
  "name": "gatepass",
  "main": "apps/api/src/worker.ts",
  "compatibility_date": "2026-08-04",
  "assets": {
    "directory": "./apps/web/dist",
    "not_found_handling": "single-page-application",
    "run_worker_first": ["/api/*"]
  },
  "observability": { "enabled": true }
}
```

---

## 4. Data model

### 4.1 Schema

```prisma
model User {
  id           String   @id @default(uuid())
  email        String   @unique
  passwordHash String
  role         Role     @default(USER)
  createdAt    DateTime @default(now())
  events       Event[]  @relation("organizer")
  bookings     Booking[]
}

model Event {
  id             String   @id @default(uuid())
  code           String   @unique                       // D12
  name           String
  venue          String
  city           String                                  // D33, VARCHAR(80), NOT NULL
  category       Category
  startsAt       DateTime                                // timestamptz
  pricePaise     Int
  currency       String   @default("INR")
  imageUrl       String?                                 // D30, https, ≤ 2048 chars
  seatsTotal     Int
  seatsAvailable Int
  organizerId    String
  organizer      User     @relation("organizer", fields: [organizerId], references: [id])
  createdAt      DateTime @default(now())
  updatedAt      DateTime @updatedAt
  bookings       Booking[]

  @@index([startsAt])
  @@index([category, startsAt])
  @@index([city, startsAt])                              // D33
  @@index([organizerId])
}

model Booking {
  id          String        @id @default(uuid())
  eventId     String
  userId      String
  tickets     Int
  totalPaise  Int
  status      BookingStatus @default(confirmed)
  bookedAt    DateTime      @default(now())
  cancelledAt DateTime?
  event       Event         @relation(fields: [eventId], references: [id], onDelete: Cascade)
  user        User          @relation(fields: [userId], references: [id])

  @@index([userId, bookedAt])
  @@index([eventId])
}

enum Role          { USER ORGANIZER ADMIN }
enum Category      { concert conference sports theatre other }
enum BookingStatus { confirmed cancelled }
```

Database-level guards added in migration SQL (Prisma cannot express them):

```sql
ALTER TABLE "Event" ADD CONSTRAINT seats_sane
  CHECK ("seatsAvailable" >= 0 AND "seatsAvailable" <= "seatsTotal");
ALTER TABLE "Event" ADD CONSTRAINT price_sane CHECK ("pricePaise" >= 0);
ALTER TABLE "Booking" ADD CONSTRAINT tickets_sane CHECK (tickets >= 1);
```

### 4.2 Real example objects

```json
{
  "id": "8f14e45f-ceea-467f-a1b2-3a1f0f0c9d21",
  "code": "GP-NEON-NIGHTS",
  "name": "Neon Nights: Synthwave Live",
  "venue": "Jawahar Kala Kendra, Jaipur",
  "city": "Jaipur",
  "category": "concert",
  "startsAt": "2027-02-14T13:30:00.000Z",
  "pricePaise": 149900,
  "currency": "INR",
  "seatsTotal": 240,
  "seatsAvailable": 37,
  "organizerId": "0d5c1b7a-9f2e-4b1a-8a55-6f3d9c2e7b10",
  "createdAt": "2026-12-11T11:42:09.004Z"
}
```

```json
{
  "id": "b3c9d0a1-77e2-4f18-9c33-2a5f8e1d4b66",
  "eventId": "8f14e45f-ceea-467f-a1b2-3a1f0f0c9d21",
  "eventCode": "GP-NEON-NIGHTS",
  "userId": "47a1f7e0-3b6c-4d92-8f14-5c0e9a2b7d31",
  "tickets": 2,
  "totalPaise": 299800,
  "status": "confirmed",
  "bookedAt": "2026-12-12T05:41:03.221Z",
  "cancelledAt": null
}
```

---

## 5. Core flows

**5.1 Register** `POST /api/auth/register { email, password }`
validate shape → normalize email → reject duplicate (`409 EMAIL_TAKEN`) → PBKDF2 hash → insert `USER` → sign JWT → `201 { token, user }`.

**5.2 Login** `POST /api/auth/login { email, password }`
lookup by email → constant-time verify → on failure `401 INVALID_CREDENTIALS` (same message for unknown email and wrong password) → `200 { token, user }`.

**5.3 Become organizer** `POST /api/auth/become-organizer` (auth)
`USER → ORGANIZER`; already `ORGANIZER`/`ADMIN` returns `200` unchanged (idempotent); returns a fresh token because the role claim changed.

**5.4 Create event** `POST /api/events` (auth + `ORGANIZER`|`ADMIN`)
normalize code → check pattern → validate `startsAt` in the future, `0 ≤ pricePaise ≤ 214748364` (ten tickets must still fit `INTEGER`), `seatsTotal ≥ 1` → insert with `seatsAvailable = seatsTotal`, `organizerId = actor.id` → `201`. Unique violation maps to `409 EVENT_CODE_TAKEN`.

**5.5 List upcoming** `GET /api/events`
Public. `WHERE starts_at > now() ORDER BY starts_at ASC`, returned as `{ data, meta: { page, pageSize, total } }`; `pageSize` defaults to 12 and caps at 48, and a page past the end clamps to the last page. Sold-out events are included (the UI disables booking), so the dashboard is honest about availability. The list is the search with an empty filter (D18).

**5.6 Search** `GET /api/events/search?q=&venue=&city=&category=&from=&to=&minPrice=&maxPrice=`
One parsed `EventFilter`; `q` → `name ILIKE %q% OR venue ILIKE %q%` with `%`, `_` and `\` escaped so the text is literal; `venue` → contains; `city` → case-insensitive **exact** match (D33), because "Jai" is a typo, not a city; `category` → equality; `from`/`to` → `starts_at` range, inclusive on both ends; `minPrice`/`maxPrice` → paise range, inclusive. Always composed with `starts_at > now()` and the same pagination envelope as the list (D18).

**5.7 Book** `POST /api/events/:id/book { tickets }` (auth, any role)
validate `1 ≤ tickets ≤ 10` (`400 TICKET_INVALID_COUNT` for a nonsense count, `400 TICKET_LIMIT` above the cap) → one statement (`UPDATE … RETURNING` feeding `INSERT … SELECT`, §3.4), which snapshots `total_paise = price_paise × tickets` → `201`. No row — missing event, started event, or not enough seats — → `409 EVENT_NOT_BOOKABLE`. Twenty attempts per user per minute, then `429 RATE_LIMITED` with `Retry-After: 60`.

**5.8 Cancel** `POST /api/bookings/:id/cancel` (auth, owner only)
one statement: mark cancelled where `id = $1 AND user_id = $2 AND status = 'confirmed' AND EXISTS (SELECT 1 FROM events WHERE events.id = bookings.event_id AND starts_at > $now)`; the CTE then adds `tickets` back to `seats_available`. `0 rows` → `409 NOT_CANCELLABLE` for all four causes — already cancelled, started, not yours, unknown — because confirming which ids exist would be an oracle. Double-cancel cannot double-credit seats because the `status = 'confirmed'` predicate is inside the same statement. A path parameter that is not a uuid is refused with the same `409`, not sent to the driver.

**5.9 Add seats** `POST /api/events/:id/add-seats { seats }` (auth, owner or admin)
`UPDATE … SET seats_total = seats_total + $n, seats_available = seats_available + $n WHERE id = $id` — one statement, so the CHECK constraint holds; at most 10 000 seats per request.

**5.10 My bookings** `GET /api/bookings/me` (auth) — the caller's bookings, newest first (`bookedAt desc, id asc`), each carrying its event (`code`, `name`, `venue`, `city`, `startsAt`, `imageUrl`) from one include; the same `{ data, meta }` envelope and page reader as the event lists (D28). Organizer view: `GET /api/events/mine`, which lists the caller's own events, past ones included — and, for an ADMIN, the whole catalogue, because an admin may edit and delete any event (D11) and a console that hid them listed nothing the API would let them manage. An ADMIN's rows carry one extra field, `organizerEmail`: the owner's address, lower-cased as stored, joined into the same page query (`include: { organizer: { select: { email: true } } }`) — `organizerId` is a uuid and the console has to say whose event it is. The widening exists only on that authenticated admin path: an ORGANIZER's rows do not have the property at all (not null, not `""`), and the public list and `GET /api/events/:id` never carry it, because they read the unchanged `EventRecord` rather than the admin path's `AdminEventRecord`.

**5.11 Read one event** `GET /api/events/:id` (public)
one primary-key read (`events.findById`) → `200` with the event row, or `404 NOT_FOUND` ("No such event.") when absent — and the same `404` without a query for an id that is not a uuid shape (D32). No ownership, no clock and no upcoming filter: a past or sold-out event is still readable, and the endpoint exists so the event page does not have to page the catalogue (D32). The body is the public record and nothing more: it never carries the admin console's `organizerEmail`, not even when the request presents an ADMIN token (§5.10). Registered after `/search` and `/mine`, so the `:id` parameter cannot shadow those literal paths.

**5.12 City (D33)** `POST /api/events`, `PUT /api/events/:id`, `npm run seed`
The city is derived, never demanded. `assertEventCreate` takes a caller-supplied `city` (trimmed, ≤ 80 characters, otherwise `400` with field `city`) or derives it from the venue: the last comma-separated segment, trimmed (`Jawahar Kala Kendra, Jaipur` → `Jaipur`); a last segment that is empty falls back to the venue itself; the result is clamped to the column's 80 characters, because a venue may be up to 200 and a value nobody typed must not become a 500. `assertEventUpdate` applies a supplied city, otherwise re-derives it **whenever the patch moves the venue**, and leaves the column untouched when the patch touches neither — so moving an event never leaves it filed under the city it left. `city` is not in the required-field list on either path.

Migration `20261212171612_add_event_city` (applied 2026-12-12): add `city VARCHAR(80)` nullable → `UPDATE "events" SET "city" = left(COALESCE(NULLIF(btrim(split_part("venue", ',', -1)), ''), btrim("venue")), 80)` → `SET NOT NULL` → `CREATE INDEX "events_city_starts_at_idx" ON "events"("city", "starts_at")`. On the dev catalogue the backfill turned five venues that end in `, Jaipur` into `Jaipur` and `Jaipur Convention Centre, Sitapura` into `Sitapura`, with zero null or blank cities. That last row is why the seed states the city for all nine events explicitly — `Jaipur` on the original six, and `Mumbai`, `Bengaluru` / `New Delhi` on the three added for the rotation: the heuristic cannot know a suburb from a city, and the catalogue's city is a fact the seed owns.

**5.13 Visitor geo** `GET /api/geo` (public)
No token, no database, no clock: `{ city, region, country }`, read from the Worker's request headers `CF-IPCity`, `CF-Region` and `CF-IPCountry`. Cloudflare sends the country by default and the other two only when the zone has "Add visitor location headers" enabled, so each absent or empty header answers `null` — a request with no visitor headers is `200` with three nulls, never an error. Read from `req.headers`, not `req.cf`, because the Worker serves Express through the `node:http` bridge and the bridge passes the plain header map. The Worker closes that gap itself: `apps/api/src/worker.ts` now exports a `fetch` handler rather than `httpServerHandler({ port })`, reads `request.cf` — available there and nowhere after the bridge — adds `cf-ipcity`/`cf-region` to a cloned request when they are non-empty and not already present, and dispatches it through `handleAsNodeRequest(PORT, …)`. So the city works on `*.workers.dev` with no domain and no managed transform; with no `cf` (local `wrangler dev`, tests) the original request is dispatched untouched, and the header rule itself is a pure, unit-tested helper in `apps/api/src/geo/visitorHeaders.ts`. `Cache-Control: private, max-age=60` (one visitor's location is not another's); no IP header is read, logged or echoed, and the spec pins that the body can only ever hold those three fields.

---

## 6. Business rules as formulas

Let `P` = `price_paise` at booking time, `T` = tickets, `N` = clock value at request.

| Rule | Formula |
| --- | --- |
| Valid ticket count | `Number.isInteger(T) ∧ 1 ≤ T ≤ 10 ∧ T ≤ seats_available` |
| Bookable event | `starts_at > N` |
| Booking total (snapshot) | `total_paise = P × T` |
| After booking | `seats_available' = seats_available − T` |
| Cancellable | `status = 'confirmed' ∧ starts_at > N ∧ actor_id = booking.user_id` |
| After cancellation | `status' = 'cancelled' ∧ cancelled_at' = N ∧ seats_available' = seats_available + T` |
| Event code | `code' = upper(trim(code)) ∧ code' ~ ^[A-Z0-9-]{4,32}$ ∧ ∀e≠this: e.code ≠ code'` |
| Capacity invariant | `0 ≤ seats_available ≤ seats_total` |
| Upcoming list | `starts_at > N` |
| Amount render | `₹ = paise / 100`, formatted `en-IN` |

---

## 7. UI spec

The visual language is **“box office”** (D22): cream paper, teal ink, one hot-pink stamp,
tickets cut with `clip-path`. Tokens live in `DESIGN.md` and are implemented once in
`apps/web/src/styles.css`.

### 7.1 Shell

```
┌──────────────────────────────────────────────────────────────────────────┐
│ ● Jaipur · IST      [ ticket gatepass | Events │ My bookings │ Organizer ]   ▾ account │
├──────────────────────────────────────────────────────────────────────────┤
```
A sticky top bar, three zones on a 1180px row: the status chip, the centred nav pill
(ticket mark + script wordmark + divider + links, active item filled `ink`), and the session
chip (signed out: `Sign in` + `Create account`). Under 1024px: wordmark + a `Menu` button
that opens a **full-page menu** (numbered links, session, socials, Escape/Close, focus trap,
scroll lock, focus returned to the trigger).

Every shell page ends in the full footer: quilt strip, teal block (brand, blurb, address,
socials, three link columns, decorative newsletter), legal row with payment marks, and a
bottom band (`Made in Jaipur` · `₹ INR · prices include all fees` · `All times IST (UTC+5:30)`).
Only routes that exist are links.

### 7.2 Dashboard `/`

Hero — platform copy, never catalogue counts: eyebrow `The city's ticket desk`, display headline
“Find your next / night out in the *pink city*.” (script last two words), one sentence of dek
(“Browse what's on across the city, hold your seats the moment you confirm, and cancel without a
phone call. Organisers publish in minutes.”), two **ticket-shaped** CTAs (52px, notch cut into
each side by `clip-path` — `Browse events` as the ink primary, `My bookings` as the surface
ghost), and three promises in place of numbers (`Seats held instantly` / `on confirm`,
`Free cancellation` / `before the event`, `INR, all fees in` / `UPI & cards`). Nothing in the hero
reads the events query — the section heading that follows carries the live catalogue.
Then `Upcoming events`: toolbar (search, venue, category chips with their tint dots, date,
price band) and a 3-up ticket grid.

Card: artwork 16:9 with the stamped date (`14` + `FEB`) and the category tag; title, venue,
time; a dashed perforation with two notch wedges cut out of the silhouette (`clip-path`); the
stub with price, `N of M seats left` and one action. Real copy — `₹1,499`, `37 of 240 seats
left`, disabled `Sold out` / `Booking closed` with the reason and a lock.

The sleeve links to `/events/:id`; the CTA does the same. A signed-out visitor is sent to
`/login?returnTo=<this list>` (booking is the thing behind the gate, D21).

### 7.3 Event page `/events/:id`

```
┌───────────────────────────────────────┬──────────────────────┐
│ [ large photograph · 14 FEB ]         │ From ₹1,499          │
│ CONCERT · GP-NEON-NIGHTS              │ 240 of 240 left      │
│ Neon Nights: Synthwave Live           │ Tickets   [−] 2 [+]  │
│ 14 Feb 2027 · 7:00 PM · venue         │ ──────────────────── │
│ prose · what's included · venue card  │ Total        ₹2,998  │
│ organiser                             │ [ Confirm booking ]  │
└───────────────────────────────────────┴──────────────────────┘
```
Public (no session to view). The booking form lives here, not in a modal: stepper capped at
`min(10, seats_available)`, `₹ each`, a 409 re-rendered inline as `Only N seats left — adjust
your tickets.`, success replaces the panel with `Booked. N tickets for <event>.` and a
`View bookings` link. A signed-out `Confirm booking` goes to `/login?returnTo=/events/<id>`.
Right rail under 1180px. Also: `Open in Maps`, share (copy/WhatsApp/X), cancellation copy
(“free until the event starts”), and “More this season” (three other events).

Copy on this page is **derived from the DTO only** — no line-up, doors time, age limit or
organiser biography is invented.

### 7.4 My bookings `/bookings`

A **calendar** by default, a list on demand. Month grid (Monday-first) with the weekday header,
out-of-month days muted, today ringed, and one chip per booking on its IST day: confirmed solid
in the category colour, cancelled dashed and struck through. Header: `‹ March 2027 ›`, a
`Calendar / List` toggle, a status filter. Right rail: the selected booking (`Confirmed` pill,
name, time · venue, `Code / Tickets / Paid`, `View event`, `Cancel`) and `Next up`.

The list view keeps the row anatomy: event, code chip, date, `2 tickets`, `₹2,998`, status pill,
`Cancel` only when cancelable — otherwise `Starts in 3 days` or `Cancelled on 12 Dec`.
`Showing 1–12 of N bookings` and `Bookings per page` survive in both views.

### 7.5 Organizer console `/organizer`

Header (`Manage` eyebrow, `Organizer console`, primary `New event` jump link), four summary
tiles (Events · Seats offered · Seats left · Average price — all derived from `/mine`), a
search + category/status bar, and the table: thumbnail, name + `CODE · venue`, two-line date,
seat bar with `seats 37/240`, price, status pill, `Edit` / `Add seats` / `Delete`. The create
form sits in its own card below. Route guarded by role; a `USER` sees `Become an organizer`
instead (D10).

### 7.6 States that are easy to forget

| State | Where | Copy |
| --- | --- | --- |
| Loading | dashboard / event page / console / bookings | skeletons shaped like the real layout (6 cards, the event page's two columns, 3 console rows, calendar-shaped) |
| Empty | dashboard | `No events match those filters.` + `Clear filters` |
| Empty | bookings | `No bookings yet.` + `Browse events` |
| Empty | console filters | an empty result states no event matches |
| Error | any list | `We couldn't load events.` / `Something went wrong.` + `Retry` |
| 404 | event page | `This event does not exist.` + `Back to events` (no retry: a 404 is an answer) |
| 401 | any guarded page | redirect to `/login?returnTo=<path>` |
| 403 | organizer console | `You don't manage this event.` |
| Sold out / started | card + event page | disabled action with the reason and a lock, never a silent failure |
| Deleted event | bookings | `This event was removed.` row, cancel disabled |

### 7.7 Pagination and imagery (D28, D30)

Every list response is `{ data, meta: { page, pageSize, total } }`. The dashboard renders
`Showing 1–12 of 47 events` with `Prev / Next` and a page-size selector (`12 / 24 / 48`); `page`
and `pageSize` live in the URL so a filtered, paged view is shareable. Out-of-range pages clamp
to the last page rather than 404.

Cards lead with `imageUrl` at a 16:9 fixed ratio (`object-cover`, `aspect-video`). When
`imageUrl` is absent, or the browser fires `onError`, the card falls back to a deterministic
category artwork keyed by category plus the category label — never a broken-image icon, never
layout shift.

---

## 8. Risks

| Risk | Mitigation |
| --- | --- |
| Express-on-`workerd` hits an unsupported edge (streaming, keep-alive, `req.socket`) | Phase 1 spike deploys a hello + DB read before any domain code; `server.ts` keeps the Node path runnable; keep middleware to JSON body, routing, error handler |
| Free plan 10 ms CPU kills auth | Workers Paid from day one; PBKDF2 iteration count documented as the reason |
| Prisma 7.10.1 client-engine flag differs from docs (`engineType` vs `queryCompiler` preview) | Phase 1 verifies the exact generator block; fallback is explicit `previewFeatures`; worst case the adapter is used with the default engine |
| Neon HTTP driver cannot do interactive transactions | Booking and cancellation are single CTE statements by design (D13) |
| Event code race between two organizers | DB `UNIQUE` is the source of truth; `P2002` mapped to `409`, not pre-checked |
| Seat oversell race | Single conditional `UPDATE … RETURNING`; integration test fires two parallel books for the last seat and asserts exactly one `201` |
| Clock-dependent tests flake near midnight | `Clock` injected everywhere; tests pass a fixed `now` |
| Timezone bugs | UTC in DB, ISO on the wire, single `formatIST` helper on the client, tested |
| `localStorage` JWT readable by XSS | Documented trade-off (D7) + strict CSP, no third-party scripts, no `innerHTML`; the README states the production alternative (httpOnly cookie on one origin) |
| Integration tests pollute data | A dedicated `test` branch of the Neon project; every test file truncates `Booking`, `Event`, `User` (`RESTART IDENTITY CASCADE`) in `beforeEach`, and integration specs run serially |
| Prisma client crashes in `workerd` with a WASM error | `runtime = "workerd"` in the generator block is verified by the deployed Worker in Phase 1, before any model exists |
| Rate limits are per-location and approximate | Documented in the README; the limiter is a port with an in-memory fake, so a Durable-Object implementation can replace it without touching route code |
| AI history not captured | `prompts/` written at the end of every work session, before closing it; reviewed in the Phase 9 audit |
| Assessment rejects reused repo | Repo created 2026-12-11 with this file as commit #1; no history, files, or ideas carried from the previous katas |

---

## 9. Phased build plan

| Phase | Work | Acceptance criterion |
| --- | --- | --- |
| **0. Foundation** | Repo, workspaces, tsconfig, ESLint/Prettier, CI skeleton, this plan | `npm test` passes in CI on an empty suite; `docs/PLAN.md` committed |
| **1. Platform spike** | Express on Worker, one Prisma→Neon read, deployed | ✅ **Done 2026-12-11** — live `/api/health` → `200 {"ok":true,"db":"ok"}` against the Neon branch; 1.59 MB gzip, 48–54 ms startup |
| **2. Domain** | Money, code normalization, ticket validation, clock, error types — pure TDD | Every row of §6 backed by a unit test; no DB, no HTTP in this phase |
| **3. Schema & repository** | Prisma schema, migration, constraints, repository + integration tests on a Neon schema | Schema + initial migration committed; DDL applied to `production` via the Neon MCP (`prepare` → verify → `complete`) because this machine cannot resolve `*.aws.neon.tech`, and `_prisma_migrations` was written to match (checksum `74f57ffa…`, 20 steps) so `migrate deploy` stays consistent. **Next:** repository + integration specs, with the `test` branch migrated by CI |
| **4. Auth** | Register, login, become-organizer, guards, rate limiting | ✅ register `201`, duplicate `409`, login `200`, wrong password `401`, weak password `400`, missing/bad token `401`, become-organizer `200` with a fresh `ORGANIZER` token, and the 6th registration in a minute `429` with `Retry-After: 60` — all verified against the live Worker |
| **5. Events** | CRUD, ownership, search filters, `mine`, pagination | ✅ **Done 2026-12-11** — organizer B gets `403` on organizer A's event for update, add-seats and delete, and the event is byte-identical afterwards; all seven filters verified independently and combined; a case-only duplicate code returns `409 EVENT_CODE_TAKEN`; the independent verifier's four findings all fixed, including the public unauthenticated int4 `500` and the unstable page order; 261 tests in 22 files, `tsc` clean; live curl matrix 63/63; Bruno 46 requests / 133 tests, twice, catalogue 4 before and 4 after |
| **6. Bookings** | `bookSeats`, `cancelBooking`, `me`, event-delete rule | ✅ **Done 2026-12-12** — 24 concurrent bookings across two users against a 2-seat event yielded exactly two `201`, seats `0/2` and matching rows; eight parallel bookings for a one-seat event yielded exactly one `201`; double-cancel restored the seat once; the 21st attempt in a minute got `429` with `Retry-After: 60`; 323 tests in 26 files, `tsc` clean; Bruno 68 requests / 193 tests; and the delete-vs-book race is closed by the `RESTRICT` key: a six-round book-and-delete-at-once harness lost zero bookings, and a raw delete of a booked event is refused with both rows intact |
| **7. SPA core** | Router, auth shell, dashboard, URL-synced filters, booking modal | ✅ **Done 2026-12-12** — 78 web tests in 9 files plus the untouched 323 API tests; `tsc` clean; build 334.62 kB JS (102.40 kB gzip); one deploy (`6c4c27c7`) serves the SPA and the API on one host, `/api/*` to the Worker and the SPA fallback elsewhere; the Playwright journey register → become organizer → create → book 2 (₹998) → cancel → My bookings passed with zero console errors; sold-out and started cards are disabled with their reason; filter state survives reload and Back; `seed:reset` leaves exactly six image-bearing Jaipur events |
| **8. SPA rest** | My bookings, organizer console, role-gated routes | ✅ **Done 2026-12-12** — the console table ships edit, add-seats and delete behind dialogs with the API's 400/403/404/409 answers (`You don't manage this event.`, `This event has bookings and cannot be deleted.`); edit sends only changed fields, so a past event can still be renamed; the two pagination bars became one shared component; QA's three P2s were fixed test-first (in-flight dismissal, mobile dialog fit, past-event edit); 120 web tests + 323 API tests, `tsc` clean, deploy `b19086a3`; the deployed console created, edited, topped up and deleted a disposable event and left the six-event catalogue intact; the full register → become organizer → create → book → cancel → My bookings journey still passes |
| **9. Design pass** | `opendesign` directions, tokens, reskin of every screen, a11y sweep, screenshots, deploy | ✅ **Done 2026-12-12** — three prototypes from one brief, “box office” chosen and iterated over three owner rounds (rail → **top bar + full-page mobile menu**, modal → **event page owns booking**, list → **calendar**); `DESIGN.md` written and `styles.css` is its only implementation; clip-path ticket cards; full footer (brand, address, socials, three link columns, newsletter, legal + payment marks, bottom band); self-hosted Bricolage Grotesque + Instrument Sans + Kaushan Script with the latin-ext subset that carries `₹`; new public **`GET /api/events/:id`** (D32) and `category` on the bookings' event block; focus trap + focus return, `aria-invalid`/`aria-describedby`, blocked actions that read as blocked; **333 API + 198 web tests, both `tsc` clean**, build 393.46 kB JS (115.66 kB gzip) / 68.23 kB CSS (14.02 kB gzip); deployed as Worker version `92f5e99b-7334-4ed3-8801-665f5c09009d`; 19 screenshots in `docs/SCREENSHOTS/` against the deployment with **zero console errors**, the six-event catalogue intact and every offerable event back at full seats after a book-and-cancel |
| **10. Finish** | README, test report, `prompts/` audit, CI integration tests | README setup works from a clean clone; every deliverable in §10 present |

---

## 10. Open micro-decisions and defaults

| Question | Default the agent will take |
| --- | --- |
| Pagination page size | Default 12, max 48; `pageSize` 1–48 (unparseable or below 1 → 12, above 48 → 48), and a `page` past the end clamps to the last page |
| Rate limiter thresholds | login 10/60 s per IP, register 5/60 s per IP, book 20/60 s per user, charged per attempt (valid or not) and mounted after authentication; a `429` carries `Retry-After` |
| Placeholder palette | One Tailwind gradient per category; no third-party image services, no stock photography in the repo |
| Search result pagination | Superseded the old hard `LIMIT 100`: count and page share one predicate, and every list/search response is one `page`/`pageSize` window of that predicate. A trigram index is the next step when `q` stops being fast |
| Toast/notification library | `sonner` |
| Icons | `lucide-react` |
| Forms | The SPA ships controlled forms; `react-hook-form` + shared zod from `packages/shared` are deferred to the Phase 9 finish/refactor (the console needed behaviour, not a form library) |
| Client-side validation | Same zod schemas as the API, single source of truth |
| Theme | Single light theme; no dark toggle |
| i18n | None; INR and IST only |
| Password reset / email verification / refresh tokens | Out of scope; README lists them as deliberate omissions |
| Health endpoint | `GET /api/health` → `{ ok, db }` |
| API versioning | None |
| Coverage target | ≥ 90 % lines on `auth/`, `events/`, `bookings/` services; global number reported but not enforced |
| Frontend tests | Vitest + Testing Library: the stepper cap, sold-out/started disabled states, filter → URL sync, the shared pagination bar, the console's three writes and their refusals, plus the shell/auth/list states — 120 specs, all stubbed |
| `Co-authored-by:` trailer name | The actual tool used for that commit, never a generic "AI" |
| Deadline | **Unknown** — confirm from the Cutshort message/email before planning the calendar |

---

## 11. Submission compliance (assessment deliverables)

| Requirement | Where it lands |
| --- | --- |
| Public repo / bundle, fresh history | This repo, commit #1 dated 2026-12-11 |
| README: explanation, setup (api + web), screenshots, **My AI Usage** | `README.md` |
| Test report | `docs/test-report.md` (unit + integration summary) and the CI coverage artifact |
| Raw AI history | `prompts/<date>-<tool>-<topic>.<ext>`, unedited, plus README mapping table |
| TDD evidence | Three-commit rhythm (D23); `git log --oneline` reads as red → green → refactor |
| "Admin only" endpoints | `ORGANIZER` (scoped) and `ADMIN` (platform) both satisfy the guard; README states the mapping and why the scope extension exists |
| Optional live link | `https://gatepass.<account>.workers.dev` |
