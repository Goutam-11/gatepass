# Phase 5 — Events

**Objective:** publish, browse, search, edit and delete events behind one ownership rule — unit-tested against an in-memory repository, then exercised against the deployed Worker and a Bruno collection.

## Implemented

Six behaviours, each its own red → green → refactor cycle, then two defect cycles and the collection: 26 commits. An independent review afterwards added four fix cycles and two coverage commits, so the phase is 40 commits in `b479c45..HEAD` before this record:

| Behaviour | Red | Green | Refactor |
| --- | --- | --- | --- |
| Input and query validation | `6872834` | `bd411c7` | `a6a461b` |
| Create + duplicate code | `47834f9` | `0a5472e` | `f4ddfd4` |
| Ownership / IDOR | `94da968` | `9d4a385` | `9b8656e` |
| Search + pagination | `08b7934` | `fbc8f4f` | `111a390` |
| Add seats | `bee3084` | `ceae7c5` | `9aa16d7` |
| HTTP routes | `faa0df2` | `c998d2d` | `6022134` |

| Defect | Red | Green | Refactor |
| --- | --- | --- | --- |
| Unreadable bodies | `beeef7e` | `533deae` | `e3515bf` |
| LIKE wildcards | `8bd48f4` | `228c16c` | `6ea797c` |

The routes cycle carries one extra commit between red and green: `c22c263`, `test: correct three route assertions before implementing them`. It fixed my spec, not the code (see Issues 3). The collection is `d3780d5`, `test: grow the collection to the events endpoints`.

The verifier pass (Issues 6):

| Fix | Red | Green | Refactor |
| --- | --- | --- | --- |
| int4 ceiling on paise and seats | `5e8ba85` | `5afbbd2` | `e3898f5` |
| body-parser's 4xx marker | `a4a3732` | `d55ce86` | `6feea91` |
| update loses its row to a delete | `d7aa1a5` | `e3f8ffc` | `ea3878b` |
| stable page order | `df8b44c` | `93d554e` | `7841f84` |

`c9ae938` closes the four weak assertions the verifier named and adds `pageSize=0` and a negative page at the HTTP boundary; `ec84562` makes a collection run net-zero by deleting the events it creates.

Files: `src/events/{types,validation,filter,service,repository,routes}.ts`, `src/lib/prismaErrors.ts` (the shared unique-violation and `P2025` matcher), `src/lib/httpErrors.ts` (body-parser detection), `src/events/routes.ts` mounted from `app.ts`, and `currentActor()` added to `src/auth/guard.ts`. Tests: `tests/unit/{eventValidation,eventFilter,eventService,eventRepository,eventRoutes}.test.ts` and `tests/support/fakeEvents.ts`, an in-memory repository that reproduces the unique code index and the search predicates.

What the endpoints do:

- `POST /api/events` — auth plus `ORGANIZER|ADMIN`; `organizerId` comes from the token, never the body; the code is normalised by `lib/eventCode.ts` (`trim → uppercase`, `^[A-Z0-9-]{4,32}$`); `seatsAvailable = seatsTotal`; a lost unique-index race maps to `409 EVENT_CODE_TAKEN` by matching Postgres `23505` / Prisma `P2002` structurally.
- `GET /api/events` and `GET /api/events/search` — public, upcoming only, filters `q`, `venue`, `category`, `from`, `to`, `minPrice`, `maxPrice`, envelope `{ data, meta: { page, pageSize, total } }`, `pageSize` default 12 and maximum 48, a page beyond the end clamped to the last page.
- `GET /api/events/mine` — auth; the caller's events, past ones included.
- `PUT` and `DELETE /api/events/:id` — owner or platform `ADMIN`, otherwise `403 FORBIDDEN`; `404` when the event is gone.
- `POST /api/events/:id/add-seats` — owner or `ADMIN`; both counters grow by `n` in one `UPDATE`.

## Issues

**1. LIKE wildcards leaked the whole catalogue.**
Against the deployed Worker, `GET /api/events/search?q=%` returned every upcoming event, and `q=_` matched every event with at least one character. Prisma's `contains` compiles to `ILIKE '%' || $1 || '%'`, so user text was a pattern, not text. Fixed by escaping `\`, then `%` and `_`, before the query — Postgres LIKE's default escape is backslash — with tests for `100% Live`, `hall_a` and a literal backslash. The first live matrix passed 61 of 63 checks; after the fix, 63 of 63.

**2. A malformed JSON body was a 500.**
`express.json()` errors carry their own 4xx status, but the error mapper sent every non-`DomainError` to the generic 500 branch. Now a malformed body is `400 VALIDATION` and an oversized one `413`, with a fixed message and never the parser's text — that text quotes the request body.

**3. Three of my own assertions were wrong.**
Found when the empty router ran them. Validation reports the first failing field in document order, so one case cannot name two fields; `q=NEON` matched "Alpha Neon", not the other event; and `/mine` is not role-gated, so a `USER` legitimately gets an empty page rather than a `403`. The correction commit is `c22c263`; the 403 matrix keeps only the routes where a role or ownership is genuinely required.

**4. The Bruno CLI ignores `http.params`.**
Bruno CLI 4.4.0 parses the block into the request object but never appends it when sending, so query strings had to live in the URL. The teammate who found it documented it in the collection README rather than leaving a silent trap.

**5. A rate-limit 429 cascaded into false 403s.**
When the second organizer's registration was rate limited, `tokenB` was undefined, so three IDOR requests sent an empty bearer token and failed at the guard with `401` instead of reaching the ownership check. A reviewer running the collection twice inside a minute will see exactly this; wait sixty seconds rather than editing the assertions.

**6. An independent verifier found four things the suite had missed.**
After the phase was first recorded, teammate `qa` reviewed the implementation and attacked the deployed Worker rather than reading the tests. Four findings:

- **A1 — a public, unauthenticated 500 on integer overflow.** `GET /api/events/search?minPrice=9999999999` passed validation, reached an `INTEGER` column and made Postgres raise. `pricePaise` and `seatsTotal` on create had the same opening; add-seats was already capped, and that asymmetry was the tell. All four are now bounded to `2147483647` and answer `400` with the field named. One `boundedInteger` reader serves money and seats, so the two paths cannot drift.
- **A2 — a 4xx status was treated as proof of a client error.** The body-parser branch matched any error carrying a 4xx status, so a driver error that happened to carry `400` was reported as "The request body could not be read." and skipped the 500 log line. It now also requires body-parser's `type` marker, in `lib/httpErrors.ts`.
- **A3 — a concurrent DELETE could turn an update into a 500.** The ownership read proved the event existed; a DELETE landing between that read and the write raised `P2025`. `update` now returns null for a vanished row — the contract `addSeats` already used — and the service answers `404`.
- **A4 — the page order was not total.** Two events sharing `startsAt` could swap between the count and the page query, so a row could appear on two pages or on none. The order is now `[{ startsAt: "asc" }, { id: "asc" }]`.

All four were fixed test-first, and the history keeps that rhythm: the delete/update race was first written down as `d7aa1a5` and observed failing (the service resolved null instead of throwing, the adapter rejected instead of returning null) before `e3f8ffc` made it green.

The verifier also named four assertions that could pass for the wrong reason — a `q` that already narrowed to one row, a partial update that never checked untouched fields, a "hides past events" check that only asserted absence, and DELETE-a-second-time never exercised over HTTP. Those, plus `pageSize=0` and a negative page at the HTTP boundary, are closed in `c9ae938`. `ec84562` made the collection net-zero: a run used to create three events and delete one, so two accumulated in the live catalogue on every pass.

## Decisions

- **`PUT` is PATCH-shaped.** Only the keys present are validated and written. `seatsTotal` is refused by name (`400`, "use POST /api/events/:id/add-seats") so inventory has one door.
- **Ownership is settled before the body is validated.** A stranger cannot probe the schema with invalid payloads, and "gone" (`404`) is decided before "not yours" (`403`).
- **add-seats is one typed Prisma `update` with two `increment`s**, not the raw statement PLAN §3.3 anticipated in `events/event.sql.ts` (a file that Phase 5 did not write). One `UPDATE` still satisfies D13 and the CHECK constraint sees a single consistent row, while the typed client keeps row and date mapping; the raw path would hand-map `snake_case` rows and timestamp types — the class of fragility that produced the `23505` surprise in Phase 4. §3.3 was amended to match.
- **Page clamping is explicit.** Count with the same predicate as the rows, derive `lastPage`, clamp. `pageSize` is 1–48: default 12, unparseable or below 1 falls back to 12, above 48 becomes 48. PLAN §10's old "outside `{12,24,48}` clamps to 12" row was wrong and was corrected, as was the hard `LIMIT 100` row that pagination supersedes.
- **The list and the search are one service (D18).** The list is the search with an empty filter; both share the filter builder, the predicate and the page envelope. D18 was amended to say so.
- **Search text is literal.** `%` and `_` are escaped, so a band called "100% Live" is findable and `q=%` is not a wildcard.
- **A per-request add-seats cap of 10 000** keeps the counter inside Postgres `int4` however often the request is repeated.
- **Every integer that can reach an `INTEGER` column is bounded before the query.** `pricePaise`, `seatsTotal`, `minPrice`, `maxPrice` and add-seats all pass one `boundedInteger` / `atMostInt4` reader. Postgres is the storage limit, not the validator: an overflow must be a `400` naming the field, never a `500` from the driver.
- **A 4xx status alone is not a client error.** Only body-parser's own `type` marker earns the `VALIDATION` branch; any other error carrying a 4xx keeps the `500` path, the log line and the redacted message.
- **A write that loses its row to a concurrent delete answers `404`.** `nullWhenMissing` in the repository gives `update` and `addSeats` one contract, so the two writes cannot disagree about whether a vanished row is a `404` or a `500`.
- **Pagination needs a total order.** Rows are ordered by `startsAt` and then `id`; count-then-page is two statements, so the helper documents the one staleness it accepts — `total` can be off by one under a concurrent write — instead of pretending the pair is atomic.
- **`EventPatch` omits `seatsTotal` at the type level**, so the refusal is not carried by the validator alone and a future caller cannot bypass the inventory door by constructing a patch.

## Verification

Local:

```
cd apps/api && npx vitest run          → 261 passed (22 files)
npx tsc -p apps/api/tsconfig.json --noEmit → clean
```

Deploy:

```
XDG_CONFIG_HOME="$PWD/.wrangler-home" npx wrangler deploy
→ version 879d6cbc-0c0a-40d7-9378-8f999007074d (the verifier pass ran on its predecessor, 58a47a49, whose bundle is identical)
```

The first Phase 5 deploy reported 5255.60 KiB / 1612.03 KiB gzip and 68 ms startup; later deploys, including the graded version above, print only the version id.

Live curl matrix against the deployed Worker: 63 checks, 0 failures, recorded before the verifier pass. It covered create `201` with `organizerId` from the token, a case-only duplicate `409 EVENT_CODE_TAKEN`, `400`/`401`/`403`, malformed JSON `400`, `pageSize=100 → 48`, `page=999999 → last page`, `page=-1 → 1`, `pageSize=0 → 12`, each filter independently and all seven combined, date and price windows inclusive, literal `q`, `/mine` with and without a token, a partial update, `seatsTotal` refused, add-seats `200` twice with both counters going `200 → 225 → 250`, IDOR `403` on update / add-seats / delete with the event byte-identical afterwards, delete `204` then `404`, and the deleted event gone from search.

Re-checked live after the verifier fixes: `minPrice=9999999999` and `maxPrice=9999999999` return `400` with the field named (they returned `500` before); `q=%` returns 0 rows rather than the catalogue — no surviving event name contains a literal percent, and the escaping itself is covered by unit tests.

Bruno collection against the graded deployment, from inside `gatepass-api/`:

```
npm_config_cache="$PWD/../.npm-cache" npx --yes @usebruno/cli@4.4.0 run --env Production
→ Status ✓ PASS · Requests 46 (46 passed) · Tests 133/133
```

Run twice. The second run measured `GET /api/events` total 4 before and 4 after, so the collection is net-zero on the catalogue.

The deployed catalogue now holds four upcoming events, all from the collection's two early runs: Founders Table ×2 and Rajasthan Derby ×2. The nine `QA-*` fixtures were deleted through the API by their owner, and every collection run from `ec84562` on deletes the events it creates. The D19 seed script in Phase 9 replaces the ad-hoc data.

## Next

**Phase 6 — bookings.** `bookSeats` and `cancelBooking` as single CTE statements, `GET /api/bookings/me`, and the two races that matter: parallel double-book for the last seat must yield exactly one `201`, and a double-cancel must not inflate seats.

One consequence has to be decided first: `bookings.event_id` is `onDelete: Cascade`, so deleting an event deletes its bookings. Phase 5 has no bookings to protect; Phase 6 must decide whether an event with confirmed bookings may be deleted at all. If not, the delete path needs a refusal (`409`) or a restrictive constraint plus a domain error — otherwise `DELETE /api/events/:id` will silently destroy bookings.
