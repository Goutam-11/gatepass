# Gatepass

[![CI](https://github.com/Goutam-11/gatepass/actions/workflows/ci.yml/badge.svg)](https://github.com/Goutam-11/gatepass/actions/workflows/ci.yml)

**An event ticket booking system where inventory never oversells.**

Organizers publish events. Customers find them by name, venue, city, category, date or price,
book a whole number of seats, and cancel before the doors open. Every seat write is one atomic
statement, so two people clicking *Book* on the last seat at the same instant produce one
booking and one honest refusal — never two tickets for one chair.

[**Live app**](https://gatepass.goutamkumar-sharmq.workers.dev) · [API reference](docs/API.md) ·
[Test report](docs/TEST-REPORT.md) · [Architecture](docs/ARCHITECTURE.md) ·
[Data model](docs/DATA-MODEL.md) · [My AI usage](#my-ai-usage)

![The Gatepass dashboard: a hero over a grid of ticket-stub event cards](docs/SCREENSHOTS/01-dashboard.png)

---

## Try it in thirty seconds

The deployed app is one origin — SPA and API on the same Worker, no CORS, no second host:

**<https://gatepass.goutamkumar-sharmq.workers.dev>**

| Account | Password | What it is |
| --- | --- | --- |
| `organizer@gatepass.dev` | `Gatepass#2027` | Owns six of the nine seeded events. Creates, edits, adds seats, deletes. |
| `admin@gatepass.dev` | `Gatepass#2027` | Platform-wide. Sees the whole catalogue in the console, with an `Organizer` column, and can edit or delete anyone's event. |
| *register a new one* | — | A plain `USER`: browse, book, cancel, and promote themselves to organizer from `/organizer`. |

The seed is a real catalogue, not three lorem-ipsum rows: **nine events across four cities**
(Jaipur ×6, Mumbai, Bengaluru, New Delhi), with prices in rupees, real venues, and one event —
`GP-FOUNDERS-TABLE` — **deliberately sold out at 0/120 seats**, because a disabled state is a
thing a reviewer should be able to look at.

---

## What it does

**For customers**

- A dashboard of events with **URL-synced filters** — free text, venue, city, category, date
  range, price range — plus offset pagination (12 / 24 / 48 per page). The URL is the source of
  truth, so a filtered view is shareable, survives reload, and Back does what it should.
- An **event page that owns the booking form**: poster, venue with a map, what is included, a
  ticket stepper capped by what is actually left, a live total, and the 409 from a race rendered
  inline next to the button the customer pressed.
- **My bookings** as a calendar by default — a booking is a date before it is a row — with a list
  view for the ledger. Cancel only while the event has not started, behind a confirmation that
  names the event and the amount.
- Honest states everywhere: skeletons for a first load, `keepPreviousData` instead of a skeleton
  flash while filtering, empty states that say what to do next, `403`/`404`/`409`/`429`/`500` copy
  written by the product rather than echoed from the server.

**For organizers** — a console at `/organizer` over their own events (`ADMIN` sees all): a summary
strip, the event table with live seat counts, and create / edit / add seats / delete. The edit
form sends a **diff, not a snapshot**, so an unchanged past start time can never be "corrected"
into a 400.

**For the platform** — roles `USER` → `ORGANIZER` → `ADMIN`, ownership enforced on every write,
JWT auth, PBKDF2 password hashing at the runtime's ceiling, and rate limits counted in Postgres
because Cloudflare's binding counts per location and so cannot express a global budget.

---

## Screenshots

All of these are the **deployed Worker**, captured in one browser pass. The full set of nineteen
lives in [`docs/SCREENSHOTS/`](docs/SCREENSHOTS).

### The dashboard

![Dashboard with the hero and nine event cards](docs/SCREENSHOTS/01-dashboard.png)

*Hero, city chip and the catalogue. The city name types itself letter by letter, starting from
the visitor's detected city when there is inventory behind it.*

| Filtered | Empty |
| --- | --- |
| ![Filters applied](docs/SCREENSHOTS/02-dashboard-filtered.png)<br>*Every filter is in the URL: `?city=Jaipur&category=concert&…`* | ![Empty state](docs/SCREENSHOTS/03-dashboard-empty.png)<br>*Fixed copy plus `Clear filters`, never a blank screen.* |

### The event page

![Event page with booking form](docs/SCREENSHOTS/04-event-page.png)

*The booking form is here, not in a modal: a modal cannot show a poster, a venue, a policy and a
price at once, and it cannot be linked to. Sold-out and started events keep their page and disable
the button with the reason as the label.*

![Booking success](docs/SCREENSHOTS/05-booking-success.png)

*Success replaces the form and keeps the session on the page — `Booked. 1 ticket for Neon Nights
in Jaipur`, with `View bookings`.*

### My bookings

| Calendar (default) | List |
| --- | --- |
| ![Bookings calendar](docs/SCREENSHOTS/06-my-bookings-calendar.png)<br>*A month grid with chips cut like tickets, cancelled bookings struck through, and `+N more` when a day is busy.* | ![Bookings list](docs/SCREENSHOTS/07-my-bookings-list.png)<br>*The ledger: status, event code, booking reference, amount paid, and the cancel rule.* |

### The organizer console

![Organizer console](docs/SCREENSHOTS/08-organizer-console.png)

| Edit dialog | Admin console |
| --- | --- |
| ![Edit dialog](docs/SCREENSHOTS/09-edit-dialog.png)<br>*Prefilled, dirty-field diffing, per-field errors, Save disabled until something changes.* | ![Admin console](docs/SCREENSHOTS/19-admin-console.png)<br>*An `ADMIN` sees the whole platform plus an `Organizer` column; an `ORGANIZER` never gains it.* |

### Auth and the details

| Login | Themed date picker | Cancel confirmation |
| --- | --- | --- |
| ![Login](docs/SCREENSHOTS/10-login.png) | ![Date picker](docs/SCREENSHOTS/14-dashboard-date-picker.png)<br>*No native `<select>` or `type="date"` survives in the product.* | ![Cancel dialog](docs/SCREENSHOTS/16-cancel-booking-dialog.png)<br>*`Keep booking` is focused first; the dialog stays open while the request is in flight.* |

### Mobile

<img src="docs/SCREENSHOTS/11-mobile-dashboard.png" width="220" alt="Mobile dashboard"> <img src="docs/SCREENSHOTS/12-mobile-menu.png" width="220" alt="Full-page mobile menu"> <img src="docs/SCREENSHOTS/13-mobile-event-page.png" width="220" alt="Mobile event page">

*A floating bottom nav with a full-page menu below 1024px, the same ticket cards, the same
booking form. Focus-trapped dialogs, 44px targets, and reduced motion respected.*

---

## Run it locally

Two processes, one origin at build time. The API needs a Postgres it can reach — the project uses
[Neon](https://neon.tech) (the free tier is enough), because the Worker talks to it over the
stateless HTTP adapter.

### 0. Prerequisites

- **Node ≥ 22.18** (`node -v`; the repo was built on v24)
- **npm** (workspaces; `pnpm` is not supported here)
- A **Neon project** with an empty database, and its two connection strings:
  the **pooled** one (host contains `-pooler`) for the app, and the **direct** one for migrations.

```bash
git clone https://github.com/Goutam-11/gatepass.git
cd gatepass
```

### 1. Install

```bash
npm install
```

> If `$HOME` is not writable (some sandboxes), point npm's cache into the repo:
> `npm install --cache "$PWD/.npm-cache"`. The repo's `.npmrc` already does this.

`postinstall` runs `prisma generate`, so the typed client exists before the first typecheck.

### 2. Configure the two environments

The Worker and the Prisma CLI read different files; both are gitignored.

```bash
# The Worker at runtime: pooled URL + signing secret
cp .dev.vars.example .dev.vars

# Node tooling (prisma migrate, the seed): direct URL + the same secret
cp .env.example apps/api/.env
```

Fill in four values:

| File | Key | What goes in it |
| --- | --- | --- |
| `.dev.vars` | `DATABASE_URL` | the **pooled** Neon string (`…-pooler…`, `?sslmode=require`) |
| `.dev.vars` | `JWT_SECRET` | `openssl rand -base64 48` |
| `apps/api/.env` | `DATABASE_URL` | the same pooled string |
| `apps/api/.env` | `DIRECT_URL` | the **direct** string — migrations only |
| `apps/api/.env` | `JWT_SECRET` | the same secret |

The pooled/direct split is not ceremony: the HTTP driver opens a request per query, so a direct
string exhausts Neon's connection budget, while `prisma migrate` takes an advisory lock that
PgBouncer in transaction mode will not hold (`P1002`).

### 3. Create the schema and the demo catalogue

```bash
npx prisma migrate deploy   # applies every migration in apps/api/prisma/migrations
npm run seed                # idempotent: one admin, one organizer, nine events
```

`npm run seed` is safe to run any number of times: it upserts on `users.email` and `events.code`,
and it **never rewrites seat inventory**, so a rerun cannot resurrect seats a customer has bought
or reopen the deliberately sold-out event. Replacing the catalogue outright is
`npm run seed:reset`, which deletes every event and booking first — destructive, separate, and
never needed for a first run.

Sanity check (optional but useful — it redacts the URL before printing):

```bash
node scripts/db-probe.mjs
# ok  db=neondb  user=neondb_owner  pg=18.7  public_tables=5   (this repo's database, 2026-12-13)
```

### 4. Build the SPA, then start the Worker

`wrangler dev` serves Static Assets too, so `apps/web/dist` has to exist before it starts — one
build after a clean clone, and again after front-end changes you want the Worker to serve.

```bash
npm run build:web
XDG_CONFIG_HOME="$PWD/.wrangler-home" npx wrangler dev --port 8788
```

`XDG_CONFIG_HOME` keeps wrangler's state inside the repo for the same reason npm's cache does.
The API answers at <http://127.0.0.1:8788/api/health>.

### 5. Start the front end

In a second terminal:

```bash
npm run dev:web             # Vite on http://localhost:5173
```

Vite proxies `/api` to the Worker on `:8788`, so every `fetch` in the app stays a same-origin
path — the same shape as production. Open <http://localhost:5173> and sign in with one of the
demo accounts above.

### 6. Tests and types

```bash
cd apps/api && npx vitest run              # API suite
cd ../.. && npm test -w @gatepass/web      # web suite
npx tsc -p apps/api/tsconfig.json --noEmit
npx tsc -p apps/web/tsconfig.json --noEmit
```

No database, no network, no build step: both suites run against fakes and a stubbed `fetch`.
See [`docs/TESTING.md`](docs/TESTING.md) for what each layer proves, and
[`docs/TEST-REPORT.md`](docs/TEST-REPORT.md) for the latest run.

### API collection (optional)

`gatepass-api/` is a [Bruno](https://usebruno.com) v4 collection covering every endpoint,
including the failure paths. Run it from the collection root:

```bash
cd gatepass-api && npx --yes @usebruno/cli@4.4.0 run --env Production
```

---

## Architecture in one screen

```
Browser ── HTTPS ──> Cloudflare Worker "gatepass"        (one origin, D2)
                     │
                     ├── Static Assets: apps/web/dist  ──> React 19 SPA + CSS + fonts
                     └── run_worker_first: /api/* ──> node:http bridge ──> Express 5
                                                        │
                        guard (JWT) → validator → service → repository
                                                        │
                                     Prisma 7.10.1 + @prisma/adapter-neon (HTTP)
                                                        │
                                                  Neon Postgres (ap-southeast-1)
```

- **One app, two adapters.** `apps/api/src/app.ts` exports `createApp(config): Express` and
  imports nothing platform-specific. `worker.ts` serves it in `workerd` through Cloudflare's
  `node:http` bridge; `server.ts` runs the same app on a plain Node port. Hosting is a twenty-line
  file, not a rewrite — the plan named a third adapter (`vercel.ts`) and it was never needed, so it
  was never written; the decision record says so rather than pretending otherwise.
  This seam is also what makes the suites fast: the same factory takes faked repositories,
  limiters and clock.
- **The seat invariant is one statement.** The Neon HTTP adapter has no interactive
  transactions, so the booking path is a single CTE: an
  `UPDATE events SET seats_available = seats_available - $n WHERE … AND seats_available >= $n
  RETURNING …` feeding an `INSERT INTO bookings … SELECT`. Empty result means the seats went to
  someone else, and the customer gets `409 EVENT_NOT_BOOKABLE`. Cancelling is the mirror image,
  with the seat restore in the same statement. Availability is *never* read before it is written —
  that would be a race with a nicer error message. Full walkthrough in
  [`docs/ARCHITECTURE.md` §7](docs/ARCHITECTURE.md#7-the-booking-write-one-statement).
- **The database enforces the hard rules too.** Price paid is snapshotted inside the booking
  statement, so a later edit cannot rewrite a receipt. `bookings.event_id` is
  `ON DELETE RESTRICT`, so an event with any booking cannot be deleted even by a statement that
  raced the booking — the constraint sees committed rows a statement snapshot cannot.
- **The web app has layers, and they are one-directional:** router (`routes/`) → data
  (`api/gateway.ts`, TanStack Query keys) → features (`features/`) → components
  (`components/`) → design tokens (`styles.css` `@theme`). The `{ error: { code, message } }`
  envelope is parsed into an `ApiError`, and every screen but the two auth forms maps the
  **code** to its own sentence; `LoginPage` and `RegisterPage` show the API's message for a
  4xx (safe, because a 500 body is fixed text and never a driver message).
- **Crawlability is split where the platform splits it.** `index.html` carries the real static head
  (title, description, canonical, Open Graph, Twitter card, `WebSite` JSON-LD) because social crawlers do
  not run JavaScript; the per-route head and `Event` JSON-LD are applied at runtime for the crawlers that
  do. `robots.txt` and a twelve-URL `sitemap.xml` are static assets beside the SPA
  ([`docs/SEO.md`](docs/SEO.md)).
- **Every request leaves one line.** A JSON log with `cf-ray` as the correlation id, the route *pattern*
  and — when there is one — the domain code and the actor's id and role. Writes, refusals and slow reads
  are always logged; only uneventful 2xx GETs are sampled, and the field list is fixed so a body or a
  token cannot land in it. That is what makes a 409 countable instead of silent
  ([`docs/OPERATIONS.md`](docs/OPERATIONS.md#9a-reading-the-logs)).
- **The catalogue is cached, the money is not.** Public reads answer `public, s-maxage=30` and are served
  from the Worker's own cache on a hit — and every public read says which happened in
  `x-gatepass-cache: hit | miss | bypass | off`, so the claim is checkable rather than inferable; per-user
  reads and every write answer `private, no-store`, and a
  request carrying `Authorization` bypasses the cache entirely. A list seat count may be 30 s old; a
  booking never is.
- **The visual contract is a file.** [`DESIGN.md`](DESIGN.md) is the direction ("box office"),
  the palette, and the rules; `apps/web/src/styles.css` is its only implementation; the approved
  prototype is `opendesign/mockups/box-office/`.

---

## Where this deviates from the brief

The brief is an `Event Ticket Booking System` spec with a fixed endpoint list. Two places where
the shipped product says something different are stated here rather than buried, because a
reviewer will find them anyway.

**1. Event writes are ownership-scoped, not admin-only.**

The brief says the event write endpoints are *Admin only*. Gatepass implements **ownership**
(decision D11): `POST /api/events` requires `ORGANIZER` or `ADMIN`, while `PUT`, `DELETE` and
`add-seats` check the caller against the event's `organizerId`. An organizer can only mutate
their own events; an admin can mutate any; anyone else gets `403`.

Why: the moment the product has an organizer console — and a console is the only way to create an
event without hand-crafting a JSON request — a platform where every edit needs a human
administrator is not a marketplace, it is a guest list. Roles, the promotion path
(`POST /api/auth/become-organizer`) and the console all existed before the deviation became
visible, so the honest description is "the brief's admin-only rule replaced by ownership". The
admin-only behaviour is still one call away: sign in as `admin@gatepass.dev` and every event in
the catalogue is editable.

**2. Five endpoints, one query parameter and one column were added.**

| Addition | Why |
| --- | --- |
| `GET /api/events/:id` | The event page must not page the whole catalogue to render one poster. Public, returns the shared `404 NOT_FOUND` for unknown ids, past and sold-out events included. |
| `?city=` on `GET /api/events` and `/events/search` | Multi-city is real data (D33): `events.city` is derived from the venue, indexed with `starts_at`, and filterable server-side. A client-side city list would advertise cities the API cannot serve. |
| `GET /api/geo` | Returns the Worker's view of the visitor's `{ city, region, country }` from Cloudflare's headers, three nulls when absent. Public, header-only, no token, no IP stored. Used only to preselect a city filter and prefill a venue. |
| `events.city` | The column the two above exist for. Backfilled by migration `20261212171612_add_event_city`, derived on create, re-derived when a patch moves the venue. |
| `GET /api/events/mine` | The brief has no "my events" read; the console needs one. Returns the caller's events, or the whole catalogue for an `ADMIN`. |
| `POST /api/auth/become-organizer` | The brief has three roles implied but no way into the middle one. Registering as `USER` and promoting in place is what makes the organizer console reachable without an admin creating your event for you (D10). |
| `GET /api/health` | The deployment has to be able to say what it is and whether the database answers. Returns `{ ok, db, ms, queries, steps, colo }`. |

Three things worth knowing before you test them. `GET /api/bookings/me` is brief-exact but
answers a `{ data, meta }` envelope rather than a bare array, the same pagination dialect as the
event lists. `PUT` is PATCH-shaped: send only the fields that changed, and a field you omit is
left alone. And the rate limits are **global**, counted in Postgres — `5/min/IP` register,
`10/min/IP` login, `20/min/user` booking — with `Retry-After: 60`; running the Bruno collection
four times inside a minute earns you a legitimate `429`.

Every one of these is recorded with its rationale in the decision table
([`docs/PLAN.md`](docs/PLAN.md) §1, D32 and D33) rather than in a footnote.

## Known gaps

The documentation pass read the code back against the docs and found four defects; the next pass
closed three of them and then took on the operational ones. Everything below is stated as **was → now**,
each with the commit or the record behind it.

| Was | Now |
| --- | --- |
| `PUT`, `DELETE` and `add-seats` answered a malformed id with `500 INTERNAL_ERROR`. | Every event route refuses the shape before the store and answers the shared `404 NOT_FOUND` ([`decisions/phase-10-gap-closure.md`](decisions/phase-10-gap-closure.md)). |
| `POST /api/auth/register` accepted `not-an-email`. | Registration refuses it with `400 VALIDATION` and an `email` field error before it hashes anything; login still answers `401` identically to an unknown account. |
| `SEATS_INSUFFICIENT` and `EVENT_PAST` were declared codes nothing could emit, and `assertValidTicketCount` was a second implementation of the ticket rule with 23 specs and no caller. | Both codes and the helper are gone; the rule lives where it is enforced. |
| An unknown email answered faster than a wrong password. | Login runs one PBKDF2 derivation against a fixed dummy record on both paths, so the two failures cost the same work and return the same `401` ([`decisions/phase-11-hardening.md`](decisions/phase-11-hardening.md)). |
| `rate_limit_windows` was never pruned. | A daily Cloudflare Cron Trigger (`17 3 * * *`) deletes windows older than 24 h from a `scheduled()` handler — no extra scheduler, no extra secret ([`docs/OPERATIONS.md`](docs/OPERATIONS.md) §6.5). |
| `main` was protected by habit, not by a gate. | CI runs both suites, both typechecks, the production build and a documentation link check on every pull request, and `main` requires it — including for the owner ([`docs/CI.md`](docs/CI.md)). |
| The app told a crawler nothing. | Real static head tags, `robots.txt`, a twelve-URL `sitemap.xml`, a 1200×630 card, per-route heads and `Event` JSON-LD ([`docs/SEO.md`](docs/SEO.md)). |

What is still open, and deliberately so:

| Gap | Detail |
| --- | --- |
| No committed **integration** suite | CI is a real gate now, but a hermetic one: nothing in it opens a socket. The parallel-booking and double-cancel evidence is still a recorded live probe plus the `events_seats_sane` CHECK constraint. [`docs/CI.md`](docs/CI.md) names the secret and the job shape that would close it; [`docs/TEST-REPORT.md`](docs/TEST-REPORT.md) §8 rates every claim by the strength of its evidence rather than rounding them all up. |
| The email rule is deliberately loose | `^[^\s@]+@[^\s@]+\.[^\s@]+$` after trim and lowercase: it accepts tags, subdomains and long TLDs, and will also accept oddities such as `a@b..c`. A sanity check, not an RFC 5322 claim. |
| An event link unfurls with the **site** card | Social crawlers do not execute JavaScript, so per-event Open Graph tags are correct in the DOM and invisible to WhatsApp or Slack. Only prerendering or edge rendering would fix it; [`docs/SEO.md`](docs/SEO.md) says so instead of implying otherwise. |

---

## Testing

The commit history is the evidence: **381 commits** built the product — everything up to
`04ea870`, which is the boundary a reviewer can `git log 04ea870` against; the documentation and
gap-closure commits that carry this package sit after it. Of those 381, **130 are `test:`** commits
written and run *before* the implementation, **129 `feat:`**, **74 `refactor:`** and **13 `fix:`**,
and 103 commit messages carry an explicit `(red)` marker.

| Suite | Tests | Files | Proves |
| --- | --- | --- | --- |
| API (`apps/api/tests/unit`) | 427 | 31 | auth, rate limits, ownership/IDOR, the booking CTE, cancellation, filters, pagination, error mapping |
| Web (`apps/web/src/**/*.test.tsx`, `apps/web/tests`) | 312 | 35 | every screen state, URL-synced filters, dialog behaviour, the calendar, the console, a11y roles |
| **Total** | **739** | **66** | both `tsc --noEmit` clean; build 420.48 kB JS (123.69 kB gzip) + 72.19 kB CSS (14.64 kB gzip) |

The arithmetic, because a changing count should always be explainable: the API suite went
375 → 367 in the gap closure (fifteen specs added, twenty-three deleted with the unreachable helper)
and 367 → 372 in the hardening pass (the cron prune, the login-timing pair). The web suite went
258 → 310 with fifty-two specs for the SEO pass. Nothing was removed that could run.

CI runs this on every pull request: the same commands, no secrets, plus a check that every relative
link and image in the documentation still resolves ([`docs/CI.md`](docs/CI.md)).

Both suites run against faked repositories and a stubbed `fetch` — no database, no network, no
build — in about sixteen seconds. What that buys, and what it does not, is worth being precise
about:

- **Pinned by a committed test.** The booking statement is one statement with the required
  predicates and bound values, and the fake Prisma's `$transaction` throws, so reaching for an
  interactive transaction fails the suite. Cancelling restores seats inside the same statement. A
  second cancel matches no row and is refused. The limiter is keyed per **user** for bookings and
  per **IP** for auth, a refusal is `429` + `Retry-After: 60` and never reaches SQL, an invalid
  ticket count still spends one attempt, and an unreachable counter fails **open**. An organizer
  gets `403` on another organizer's event before the body is validated, so a stranger learns
  nothing. A malformed id never reaches the store.
- **Recorded from live probes against the deployment, not from a committed test.** The concurrency
  claim itself: eight parallel bookings against a one-seat event produced exactly one `201` and
  seven `409`, and an independent verifier's 24 concurrent bookings against a two-seat event
  granted exactly two — both in [`decisions/phase-6-bookings.md`](decisions/phase-6-bookings.md).
  The literal `20`-then-`429` booking budget and the live double-cancel sequence (`200` then `409`,
  one seat restored) come from the same place.
- **Honest gap.** There is **no committed integration suite and no CI workflow** in this
  repository. The parallel-request evidence is a recorded live run plus the
  `events_seats_sane` CHECK constraint (`seats_available BETWEEN 0 AND seats_total`) in the initial
  migration; the policy that such specs belong in CI is in D6, but the suite itself was never
  written. [`docs/TEST-REPORT.md`](docs/TEST-REPORT.md) §8 states this plainly and rates each claim
  by the strength of its evidence rather than rounding them all up.

File-by-file tables, assertion names and reproduction commands:
[`docs/TEST-REPORT.md`](docs/TEST-REPORT.md) and [`docs/TESTING.md`](docs/TESTING.md).

---

## My AI Usage

The brief asks which AI tools, how they were used, and what the impact was. Short version: one
model did most of the typing, a human made every product decision and rejected a lot of the
output, and the interesting part of the record is what the AI got wrong.

### Tools

| Tool | Used for |
| --- | --- |
| **DeepSeek V4.1 Flash** in the **DeepSeek Harness** (`dsh`) | the coding agent for essentially all implementation, tests, refactors, docs and commit messages — as one lead agent plus parallel sub-agents |
| **Neon MCP server** | reading the live schema, verifying a migration on a temporary branch, and writing the `_prisma_migrations` ledger row by hand when DNS made `prisma migrate` impossible (see [`docs/OPERATIONS.md`](docs/OPERATIONS.md)) |
| **Playwright** (headless Chromium) | browser QA against the deployment: the journey passes, the mobile viewport measurements, the dialog focus traces, and every screenshot in `docs/SCREENSHOTS/` |
| **Bruno CLI** | running the checked-in API collection against the deployment (`gatepass-api/`) |
| **wrangler** | local `workerd`, deploys, `tail` for production errors, deployment and version listing |

### How

1. **Test-first, enforced by the harness rather than by good intentions.** Every behaviour started
   as a failing Vitest spec committed as `test: … (red)` — and *run*, with the failure pasted into
   the session — then the smallest implementation (`feat: …`), then `refactor: …` under green.
   The AI wrote the failing test, ran it, and was not allowed to write production code in that
   step. The rhythm is graded, so it was not squashed afterwards.
2. **A decision table before the code.** `docs/PLAN.md` (§1, D1–D33) is the contract; the agent was
   told to read it before touching behaviour and to amend it in the same commit as any change of
   decision. That is what kept 381 commits from becoming 381 opinions.
3. **Parallel sub-agents with disjoint write scopes, and a human as reviewer.** Phases 7–9 ran up
   to four agents against partitioned directories, a `flock` around `git add && git commit`, and
   the lead reviewing the diff. This is where it is genuinely faster: UI slices that do not touch
   each other can land in parallel while the API is being extended.
4. **Screenshot-and-probe review loops.** The owner looked at the deployed app on a real screen
   and reported defects in plain language ("the search field resets itself mid-word", "the hero
   reads like a flyer", "the calendar colours are a lie"). Each report became a failing test, then
   a fix. Six such rounds are recorded in [`decisions/phase-9-design.md`](decisions/phase-9-design.md).
5. **The AI was also used as an adversary.** Independent "verifier" passes fired concurrent
   bookings, delayed responses and malformed ids at the deployment, and those probes — not the
   unit suites — are what found several of the production bugs below.
6. **Documentation as a second pair of eyes.** This README, `docs/`, and the decision records were
   drafted by the agent from the code it had written, then corrected against the deployment. That
   pass earned its keep: writing the API reference by hand from the handlers turned up four things
   the green suite was happy with — a `500` for a malformed id on three routes, an email field
   that accepted `not-an-email`, two error codes nothing could emit, and three documents describing
   code that does not exist. Three of them are now fixed, test-first, in the gap-closure pass
   ([`decisions/phase-10-gap-closure.md`](decisions/phase-10-gap-closure.md)). The raw session
   exports in [`prompts/`](prompts/) are the unedited record of all of it (D25).

### What it accelerated

Breadth. A reviewer-gradable product needs a working API, 682 tests, a designed SPA with every
loading/empty/error state, an operations story, a screenshot set and a decision log. The cost of
each individual piece is small; the cost of all of them together is not. About thirty-one hours of
commit history (2026-12-11 17:15 IST to 2026-12-13 00:24), 381 commits, and no dropped slice — the
agent's willingness to do the boring parts (one more 409 state, one more IDOR test, one more
loading skeleton) is what made the volume possible.

It was also fast at the genre of work that is *research rather than judgement*: establishing that
`workerd` caps PBKDF2 at 100 000 iterations, that Cloudflare's rate-limit binding counts per
location, that Postgres raises `23001` (not `23503`) for `ON DELETE RESTRICT`, that Prisma's unique
violations arrive as SQLSTATE `23505` and not `P2002`. Each of those was proven with a probe and
written into `AGENTS.md` as a platform ceiling, so it is never paid twice.

### Where it went wrong

The failures are more informative than the successes, and all of them are in the decision records:

- **A navigation rail was built, shipped, and thrown away.** After one reference round the agent
  implemented the whole shell — a 248px side rail, wordmark bottom-left, floating mobile nav,
  reskinned dashboard, auth screens, console — before the owner had seen it on a screen. The next
  reference round killed the rail; the one after killed the booking modal too. About a day of work
  discarded, because the agent optimised for "the direction is stated" instead of "the direction is
  confirmed". The lesson is in `HANDOFF.md`: do not implement past the prototype until someone has
  looked at all of it.
- **A state-reset bug that no unit test could see.** The dashboard's URL→input sync effect depended
  on the *debounced* value, so the moment the debounce fired it compared a stale URL with a new
  value and wrote the old text back into the field. Letters appeared, vanished and reappeared, and
  every oscillation was another fetch. It took a human typing in a browser to notice; the fix is a
  `written` ref that lets the URL overwrite an input only when the two genuinely disagree.
- **The fakes hid a live-only 500.** After a deploy, `GET /api/events/does-not-exist` answered
  `500 INTERNAL_ERROR` instead of `404`, because a non-UUID string reaches Postgres as a `uuid` cast
  error — something a fake repository can never reproduce. 85 green specs had nothing to say about
  it. Fixed test-first by making the *store read* the assertion ("a malformed id never reaches the
  repository"), which is the pattern now used for every "the fake would not have told me" bug.
- **Three driver-code guesses in a row, each one a deploy.** The event-delete path returned a 500
  for a booked event because the refusal was matched as `23503`/`P2003`/`P2014`; the real code is
  `23001`, `restrict_violation`. The class fix was institutional: the 500 handler now logs the
  driver's structural `code` and `meta`, so the next surprise costs one request instead of one
  deploy.
- **A real purchase failed with a 500.** A large legal booking overflowed `int4` when the total was
  computed. The fix derives the price ceiling from the schema rather than picking a business number
  — the largest legal ten-ticket purchase has to fit in an `INTEGER`.
- **Process cost, paid in downtime.** Two prototypes, two reskin agents and a preview server on a
  7.5 GB machine exhausted a tmpfs and killed a session; and in one parallel phase a broad
  `git add` staged a file another agent was still writing, producing a commit whose author label
  lies. Both are recorded in the phase records, and both changed the rules (at most three agents
  and one server; `git diff --cached --name-only` before every commit).

### The honest assessment

The AI was a very fast, very literal collaborator with no product judgement and no memory of a
screen. Every defect above is a version of the same mistake: it did what was asked, precisely,
including when what was asked was wrong or half-specified. What worked was a process that made
being wrong cheap and visible — failing tests before code, a decision table before behaviour,
screenshots and probes after deploy, and a human who looked at the result and said "no". The code
is mine in the sense that matters for a review: I can explain every line of it, including the
parts I had to have explained to me twice.

---

## Docs map

Everything below is part of the submission; `docs/PLAN.md` and `decisions/*` were written *before*
and *during* the work and are left exactly as they were, so the record shows the plan next to the
outcome.

| File | What it is |
| --- | --- |
| [`docs/PLAN.md`](docs/PLAN.md) | The contract: decision table D1–D33, platform constraints, architecture, data flow, the plan per phase |
| [`docs/API.md`](docs/API.md) | Every endpoint with auth, params, real request/response JSON, every error code, the rate limits, the geo header contract |
| [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) | One request end to end, the three adapters, the repository/service/domain split, the booking CTE, the web layering |
| [`docs/DATA-MODEL.md`](docs/DATA-MODEL.md) | Tables, columns, constraints, indexes, the ownership rule, the delete rules |
| [`docs/TESTING.md`](docs/TESTING.md) | How to run each suite, what each layer proves, the fakes, the evidence for the hard claims |
| [`docs/TEST-REPORT.md`](docs/TEST-REPORT.md) | The actual last run: totals, durations, typecheck, build sizes, what each suite pins |
| [`docs/OPERATIONS.md`](docs/OPERATIONS.md) | Deploy, secrets, migrations (and the DNS fallback), rollbacks, logs, `/api/health`, the cron prune |
| [`docs/CI.md`](docs/CI.md) | The pull-request gate: what runs, why it needs no secrets, the branch-protection payload, and the integration job that is still missing |
| [`docs/SEO.md`](docs/SEO.md) | The static head a crawler gets, the runtime head a browser gets, the sitemap and the social card, and the limit no SPA can dodge |
| [`docs/HANDOFF.md`](docs/HANDOFF.md) | Where the build stood when the documentation pass began |
| [`docs/SCREENSHOTS/`](docs/SCREENSHOTS) | Nineteen screenshots of the deployed app |
| [`DESIGN.md`](DESIGN.md) | The visual contract: direction, palette, type, shape, motion, component rules |
| [`AGENTS.md`](AGENTS.md) | The durable rulebook for humans and agents: conventions, commands, platform ceilings |
| [`decisions/README.md`](decisions/README.md) | Index of the per-phase decision records |
| [`decisions/phase-0-foundation.md`](decisions/phase-0-foundation.md) … [`phase-9-design.md`](decisions/phase-9-design.md) | What each phase planned, built, broke and decided — including the bugs, the wrong guesses and the reversals |
| [`decisions/phase-10-gap-closure.md`](decisions/phase-10-gap-closure.md) | The three defects the documentation pass found, closed red-first, with the arithmetic behind the smaller API suite |
| [`decisions/phase-11-hardening.md`](decisions/phase-11-hardening.md) | CI and branch protection, the daily cron prune, equalised login timing, and the SEO pass — with the platform facts that ruled other options out |
| [`decisions/phase-12-scale-tranche.md`](decisions/phase-12-scale-tranche.md) | The request log, the edge cache, idempotent booking and one-wait pages — and the two findings that cost real debugging |
| [`decisions/tooling-api-collection.md`](decisions/tooling-api-collection.md) | The Bruno collection's shape and the register-budget consequence |
| [`prompts/`](prompts/) | Every raw AI session export, unedited, plus [`prompts/README.md`](prompts/README.md) mapping each session to what it produced |

---

## Stack

React 19 · Vite 8 · TypeScript 7 (strict) · Tailwind 4.3 (CSS-first `@theme`) · React Router 8 ·
TanStack Query 5 · Express 5 on Cloudflare Workers (`node:http` bridge) · Prisma 7.10.1 +
`@prisma/adapter-neon` (`PrismaNeonHttp`) · Neon Postgres · Workers Cron Triggers · GitHub Actions ·
Vitest 5 · Bruno · Playwright for QA and the social card.

Built for the **Incubyte Software Craftsperson Apprentice** assessment. Every commit is
AI-assisted and says so with a `Co-authored-by: DeepSeek <noreply@deepseek.com>` trailer.
