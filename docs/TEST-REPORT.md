# Test report

The results of the last run, on the tree that carries the submission. Every number in this file
comes from a command run on 2026-12-13 against the merge commit `6b62370` (PR #5, the scaling
tranche); the raw output is quoted below. Only documentation commits sit above it.
Nothing here was copied from an earlier report or from `docs/HANDOFF.md`.

Three passes have moved the numbers since the first version of this report, and each is stated
rather than absorbed: the phase-10 gap closure (the API suite got smaller on purpose — §2.3), the
phase-11 hardening pass (+57 specs), and the phase-12 scaling tranche (+55 API specs for the
request log, the edge cache, idempotent booking and the one-wait page read).

## 1. Environment and revision

| Item | Value |
| --- | --- |
| Repository | `/home/goutamsharma/personal-projects/incubyte-assignment/gatepass` |
| Commit | `6b62370` (`git rev-parse --short HEAD` read before the runs). A documentation-only commit (`093af20`) landed on the branch during the pass; it changes no source, so the code under test is `6b62370` |
| Run window | 2026-12-13T19:32:00+05:30 to 2026-12-13T19:38:00+05:30 |
| Node | v24.18.0 |
| npm | 12.2.0 |
| Vitest | 5.1.2 |
| Vite | 8.4.2 |
| Wrangler | 4.173.1 |
| Deployed Worker | `https://gatepass.goutamkumar-sharmq.workers.dev` |
| Deployed Worker version | `8e456fd8-c853-4e97-97e8-5d48083ff9cd`, the deploy of `6b62370` — the request log, the edge cache, idempotent booking and the one-wait page read. The live probes in §5 and §9 were run against this version |
| Working directory for API tests | `apps/api` |
| Working directory for web tests and build | repo root / `apps/web` |

## 2. Suite results

Both suites ran with the repository's own configuration, sequentially, in one shell.

### 2.1 API suite

```text
$ cd apps/api && npx vitest run

 RUN  v5.1.2 /home/goutamsharma/personal-projects/incubyte-assignment/gatepass/apps/api

 Test Files  31 passed (31)
      Tests  427 passed (427)
   Start at  19:32:37
   Duration  11.28s (tests 57%, import 35%, transform 5%, worker 2%)
```

The suite config (`apps/api/vitest.config.ts`) includes `tests/**/*.test.ts`, runs in `node`, and
sets `fileParallelism: false` so files do not interleave.

### 2.2 Web suite

```text
$ npm test -w @gatepass/web

 RUN  v5.1.2 /home/goutamsharma/personal-projects/incubyte-assignment/gatepass/apps/web

 Test Files  35 passed (35)
      Tests  312 passed (312)
   Start at  19:32:36
   Duration  12.20s (environment 45%, tests 39%, setup 9%, import 5%, transform 2%)
```

The web suite runs in jsdom with `apps/web/tests/setup.ts`, which registers `@testing-library/jest-dom`
and clears `localStorage` after every test.

### 2.3 Totals

| Suite | Files | Tests | Duration | Result |
| --- | ---: | ---: | ---: | --- |
| API (`npx vitest run` in `apps/api`) | 31 | 427 | 11.28 s | pass |
| Web (`npm test -w @gatepass/web`) | 35 | 312 | 12.20 s | pass |
| **Total** | **66** | **739** | 23.48 s sequential | **pass** |

**739 = 427 API + 312 web across 31 + 35 files.** Three passes produced this figure and each is
checkable:

- **Phase 10 made the API suite smaller** (−8): 15 specs were added for the malformed-id guard and
  the email rule, and 23 were deleted with `tests/unit/tickets.test.ts`, which exercised
  `assertValidTicketCount` — a helper no route or service imported (`dc9bf6e`). That was coverage of
  code that could not run; the ticket-limit and availability rules stay pinned in
  `bookingValidation.test.ts` and `bookingRoutes.test.ts`.
- **Phase 11 made both suites larger** (+57): `rateLimitPrune.test.ts` (3), the login timing spec
  (+1 unit, +1 HTTP), and 52 web specs across ten new files for the static head, `robots.txt`,
  `sitemap.xml`, the 1200×630 social card, the route-head module and hook, the event page's copy and
  `Event` JSON-LD, and `noindex` on the two session-only screens; then two more when the head and the
  card were generalised away from the seeded cities (`3b57bf4`, `675bb65`).
- **Phase 12 made the API suite larger** (+55), with no web change: two new files,
  `requestLog.test.ts` (9) and `httpCache.test.ts` (10), plus the specs for behaviour that did not
  exist before — `bookingService.test.ts` +10, `eventRoutes.test.ts` +9, `bookingRoutes.test.ts` +5,
  `bookingValidation.test.ts` +5, `bookingRepository.test.ts` +4, `eventService.test.ts` +3. The
  web suite is unchanged at 312 across 35 files.

`docs/HANDOFF.md` still states 633 / 375 / 29 because it is the record of the 00:23 handoff; it now
opens with a header saying so. File counts were produced independently:

```text
$ find apps/api/tests -name '*.test.ts' | wc -l
31
$ find apps/web/src apps/web/tests \( -name '*.test.ts' -o -name '*.test.tsx' \) | wc -l
35
```

## 3. Type checks

Both projects type-check clean with no diagnostics. Each command exited `0`.

```text
$ npx tsc -p apps/api/tsconfig.json --noEmit
tsc-api-exit=0

$ npx tsc -p apps/web/tsconfig.json --noEmit
tsc-web-exit=0
```

`npm run build -w @gatepass/web` repeats the web type check because its script is
`tsc -p tsconfig.json --noEmit && vite build`; the build below therefore also proves it.

## 4. Production build

```text
$ npm run build -w @gatepass/web

vite v8.4.2 building client environment for production...
transforming...
✓ 230 modules transformed.
rendering chunks...
computing gzip size...
dist/index.html                   4.39 kB │ gzip:   1.29 kB
dist/assets/index-B_peGoIb.css   72.19 kB │ gzip:  14.64 kB
dist/assets/index-CB6eGa81.js   420.46 kB │ gzip: 123.66 kB

✓ built in 342ms
```

The hashes are byte-identical to the previous report: the scaling tranche changed the API, not the
SPA, so the bundle is the same file. `index.html` is 4,395 B because it carries the real static head:
title, description, canonical, the Open Graph and Twitter Card tags, and the `WebSite` JSON-LD.

| Artifact | Raw bytes | Raw (kB) | gzip (Vite) | gzip (shell, `gzip -c`) |
| --- | ---: | ---: | ---: | ---: |
| `dist/assets/index-CB6eGa81.js` | 420466 | 420.46 | 123.66 kB | 122499 B |
| `dist/assets/index-B_peGoIb.css` | 72199 | 72.19 | 14.64 kB | 14561 B |
| `dist/index.html` | 4395 | 4.39 | 1.29 kB | 1312 B |
| `dist/og-image.png` | 272355 | 272.36 | not reported by Vite | 270246 B |
| `dist/hero.png` | 455205 | 455.21 | not reported by Vite | not measured |
| `dist/fonts/*.woff2` (5 files) | 184540 | 184.54 | not reported by Vite | not measured |
| `dist/robots.txt` | 134 | 0.13 | not reported by Vite | 138 B |
| `dist/sitemap.xml` | 2671 | 2.67 | not reported by Vite | 523 B |

The two gzip columns differ because Vite and `gzip(1)` use different settings; both are real. The
build directory is gitignored and is regenerated by `npm run deploy`.

## 5. Deployed Worker health

```text
$ curl -s -w '\nHTTP %{http_code}\n' https://gatepass.goutamkumar-sharmq.workers.dev/api/health
{"ok":true,"db":"ok","ms":22,"queries":1,"steps":[22],"colo":"CDG"}
HTTP 200
```

`ms` is the health handler's own time, `steps` one entry per probe query, `colo` the Cloudflare
location that served it. 22 ms is a warm sample — the previous report's 2092 ms was a cold sample
after the Neon Free compute had suspended, and the difference is suspend behaviour, not a
regression.

The same deployment answers the cache contract on the wire. The three public reads carry the shared
directive, the caller-scoped routes carry the private one, and a token turns a public URL private:

```text
$ curl -s -D- -o /dev/null "$BASE/api/events" | grep -i cache-control
cache-control: public, s-maxage=30, stale-while-revalidate=60
$ curl -s -D- -o /dev/null "$BASE/api/events/search?q=neon" | grep -i cache-control
cache-control: public, s-maxage=30, stale-while-revalidate=60
$ curl -s -D- -o /dev/null "$BASE/api/events/<id>" | grep -i cache-control
cache-control: public, s-maxage=30, stale-while-revalidate=60
$ curl -s -D- -o /dev/null -H "authorization: Bearer $TOKEN" "$BASE/api/events" | grep -i cache-control
cache-control: private, no-store
$ curl -s -D- -o /dev/null -H "authorization: Bearer $TOKEN" "$BASE/api/events/mine" | grep -i cache-control
cache-control: private, no-store
$ curl -s -D- -o /dev/null -H "authorization: Bearer $TOKEN" "$BASE/api/bookings/me" | grep -i cache-control
(no header)
```

The last line is a finding, not a typo: the directive is written by the events router, so the
booking and auth routes set no `Cache-Control` at all. §9.2 records it with the reason it is safe.

## 6. What each API test file pins

Counts are the per-file numbers printed by Vitest in the run above.

| File | Tests | What it pins |
| --- | ---: | --- |
| `tests/unit/authRoutes.test.ts` | 10 | HTTP contract for register/login/become-organizer: 201 with a USER token, 400 envelope with `fields`, a malformed email as 400 `VALIDATION` with `fields.email`, 409 `EMAIL_TAKEN`, 401 `INVALID_CREDENTIALS`, 401 for a missing token, a malformed email at login still answering 401 (not 400), and promotion returning a token with the new role. |
| `tests/unit/registration.test.ts` | 23 | Registration rules: USER account + claims-carrying token, stored hash is never the password, exactly-eight-character password accepted, duplicate email refused ignoring case and padding, validation before the repository, malformed addresses refused with 400 `VALIDATION` and a field error without creating an account — and a `+tag`/multi-label address still accepted. |
| `tests/unit/login.test.ts` | 3 | Right password returns a token whatever the email casing; an unknown email and a wrong password are refused identically (status, body, headers); and the unknown-email path performs exactly one `verifyPassword` call, which is the timing side channel stated as work rather than as a flaky stopwatch. |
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
| `tests/unit/requestLog.test.ts` | 9 | The log line's shape and its safety property: actor id and role but never the email, the domain `code` on a refusal at info, error level for 5xx, `unmatched` for a 404, sampling of only uneventful 2xx GETs (a slow read is never sampled), no body or `Authorization` in the line, a broken sink swallowed, and the app's real mount carrying a real response through with the route pattern intact. |
| `tests/unit/httpCache.test.ts` | 10 | The cache key's normalisation — sorted parameter names, lower-cased scheme/host, dropped default port and trailing slash, `+`/`%20` unified, no parameter dropped, repeated values keep their order, distinct pages distinct — and `resolveHttpCache`'s precedence: injected cache, then `caches.default`, then `null` under node. |
| `tests/unit/eventRoutes.test.ts` | 60 | The whole event HTTP surface: create 201/409/400/401/403, list and search filters, exact `?city=`, page/pageSize clamps, `/mine` and ADMIN email-exposure rules, public by-id read with 404 for unknown and malformed ids, PUT/DELETE, `409 EVENT_HAS_BOOKINGS`, IDOR 403s, a 401 sweep across every protected route, malformed ids on `PUT`/`DELETE`/`add-seats` answering 404 without reaching the store, the `Cache-Control` directive on every route (a refused write included), and the injected cache serving a repeated list or by-id read without touching the repository while `Authorization` and a refused read bypass it. |
| `tests/unit/eventService.test.ts` | 64 | Service rules without HTTP: create/update/delete, code normalisation and duplicates, ownership (IDOR), validation ordering, delete-with-bookings `409`, list/search filters including city, pagination and clamping, the total-and-page read going out together with a second read only past the end, and a malformed id on update/remove/add-seats refused before `findById`. |
| `tests/unit/eventValidation.test.ts` | 49 | Code shape and normalisation, future `startsAt`, https-only `imageUrl`, int4 ceilings including the ten-ticket price ceiling, partial-update semantics, city re-derivation. |
| `tests/unit/eventFilter.test.ts` | 12 | The Prisma `where` builder: upcoming-only, `q` as the only OR over name/venue, exact city, inclusive date/price bounds, LIKE wildcard escaping, organizer scope. |
| `tests/unit/eventRepository.test.ts` | 17 | Repository mapping, `23505`/`P2002` duplicate translation, both seat counters written together, add-seats as one statement, null on a vanished row. |
| `tests/unit/eventCode.test.ts` | 16 | `trim -> uppercase`, 4-32 characters, case-only duplicates collapsing to one normalised code. |
| `tests/unit/city.test.ts` | 5 | `deriveCity` from the last comma-separated segment, trimming, single-segment fallback, empty segment fallback, 80-character clamp. |
| `tests/unit/bookingRoutes.test.ts` | 19 | Book: 201 with snapshotted price, 400 `TICKET_LIMIT` / `TICKET_INVALID_COUNT`, 409 `EVENT_NOT_BOOKABLE`, 401, budget keyed per user, 429 + `Retry-After`, an invalid count still charging one attempt. Idempotency: the replay's 201 and `Idempotent-Replay: true` with no booking call and no budget spent, a first keyed attempt charged and passed through, an absent key unchanged, a malformed key 400 `VALIDATION` after the charge, and the losing side of a `23505` race answering the winner's replay. Cancel: 200, 409 `NOT_CANCELLABLE`, 401. `/me`: page envelope with the event. |
| `tests/unit/bookingService.test.ts` | 22 | Book/cancel decisions, malformed ids answered 409 before the repository is read, validation before the write, unexpected failures not disguised as domain errors, the replay returning the row the key already made (and only a unique violation becoming a replay), `/me` page clamping, and the total-and-page read going out together with a second read only past the end. |
| `tests/unit/bookingRepository.test.ts` | 14 | The booking and cancel CTEs are each one statement with the required predicates and bound values, no `$transaction`; the idempotency key rides in the same INSERT and binds `null` when absent; the replay read is scoped to `(user_id, key)` and answers null when unseen; null means "not bookable" / "not cancellable"; `/me` ordering and join mapping. |
| `tests/unit/bookingValidation.test.ts` | 18 | Whole ticket counts, `>10` refused as `TICKET_LIMIT`, the optional `Idempotency-Key` at 8 to 255 characters (both bounds, absent, and the refusal's `fields.idempotencyKey`), page defaults and clamps (pageSize max 48, page minimum 1). |
| `tests/unit/errorMapping.test.ts` | 4 | Unexpected errors return a generic 500 and never echo the driver message; malformed JSON is 400 `VALIDATION`; oversized body is 413; an internal error carrying a 4xx status still answers 500. |
| `tests/unit/geoRoutes.test.ts` | 5 | `/api/geo` is public, returns three nulls without visitor headers, reads CF city/region/country, is privately cacheable for 60 s, and never echoes the client IP. |
| `tests/unit/visitorHeaders.test.ts` | 6 | The Worker's `request.cf` to `cf-ipcity`/`cf-region` forwarding: both, city only, no `cf`, blank fields, never overwrites an existing header, casing-insensitive preservation. |
| `tests/unit/rateLimitPrune.test.ts` | 3 | The daily prune is one statement over `rate_limit_windows` only — no other table appears after `FROM`/`JOIN`/`INTO`/`UPDATE` — with `window_start <` and the cutoff **bound**, not interpolated, and it returns the deleted row count. |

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
| `src/lib/documentMeta.test.ts` | 7 | The one module that owns the route head: sets title/description/canonical/`og:*`, creates what is missing, and restores the static baseline so no page inherits the previous page's title. |
| `src/lib/useDocumentMeta.test.tsx` | 4 | The hook's lifecycle: applies on mount, re-applies when the value changes, restores on unmount, and does not fight a re-render. |
| `src/lib/eventSeo.test.ts` | 11 | The event page's copy and `Event` JSON-LD: the event's own name and city in the title, a description from date/venue/price under 160 characters, a valid ISO `startDate`, a `Place` with India as the country, paise converted to a numeric rupee price (and kept as a decimal when it does not divide by 100), `SoldOut`/`InStock`, availability closed once started, the poster only when the DTO has one, and no `undefined` anywhere in the serialised graph. |
| `tests/staticHead.test.ts` | 9 | The HTML a non-JS crawler actually receives: a title that names the product and what it sells, a description under 160 characters, an absolute canonical, the complete Open Graph card (type, url, image + dimensions, locale), the large Twitter card repeating the same copy, indexable robots plus theme colour and language, one static `WebSite`/`Organization` graph with no invented fields, and the font preloads/favicon/viewport preserved. |
| `tests/crawlerAssets.test.ts` | 6 | `robots.txt` allows the public site and disallows only `/bookings` and `/organizer`, points at the absolute sitemap; `sitemap.xml` lists the three public pages plus the nine real event pages, never a session page, dates every entry, and is a well-formed `urlset` in the sitemap namespace. |
| `tests/ogImage.test.ts` | 4 | The social card is a real PNG at exactly 1200×630, under the 400 kB the head promises, and keeps its generator alongside its copy so the image has a maintainer. |
| `tests/authMeta.test.tsx` | 3 | Login and register get their own titles and descriptions rather than the site title. |
| `tests/dashboardMeta.test.tsx` | 3 | The dashboard titles itself as the product (`Find your next night out · Gatepass`), canonicalises the filtered root to the bare origin, and refuses copy that names a city or a catalogue size. |
| `tests/eventMeta.test.tsx` | 4 | The event page's head is right before the read (a skeleton title), after it (the event's own), and carries exactly one `Event` JSON-LD block. |
| `tests/noindexMeta.test.tsx` | 3 | `/bookings` and `/organizer` emit `noindex, nofollow` — screens a crawler can never see past the login redirect. |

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
| A replay returns the booking the key already made, and moves no seats | `apps/api/tests/unit/bookingRoutes.test.ts` | `returns the booking the key already made, without booking or spending budget`: `201`, the original `id`, `idempotent-replay: "true"`, and `bookCalls` has length 0 — the seat-decrementing statement never runs, so no seat can move. The service-level twin is `returns the row the key already made, without running the statement again` in `bookingService.test.ts`. |
| A replay spends no booking rate-limit budget | same file | in the same spec, `expect(bookLimiter.keys).toHaveLength(0)`; the control `passes a well-formed key through on a first attempt and charges it` asserts `bookLimiter.keys` is `["user-1"]` for a first attempt, and `answers 400 VALIDATION for a malformed key, after charging the attempt` asserts a malformed key is charged before its refusal. |
| The losing side of an idempotency race is a replay, never a 500 | same file | `turns the losing side of a duplicate-key race into the winner's replay`: `replayMisses = 1` plus a crafted `23505` — `201` with the winner's row, `idempotent-replay: "true"`, one `book` call and two lookups. `bookingService.test.ts`'s `does not turn any other failure into a replay` keeps every non-unique error an error. |
| A cache hit does not reach the repository | `apps/api/tests/unit/eventRoutes.test.ts` | `serves a repeated list read from the cache without touching the repository`: after the first read (`cache.putCalls === 1`), `count` and `page` are not called again, the body is identical, and `matchCalls === 2`. The by-id twin is `serves a repeated by-id read without another findById` (`events.findByIdCalls === 0`), and `treats a different parameter order as the same page` proves the normalised key. |
| The cache is bypassed by `Authorization` and never stores a refusal | same file | `neither reads nor writes the cache for a request carrying a token` (`matchCalls` and `putCalls` both 0, response `private, no-store`) and `does not store a refused read` (a `404` with `putCalls === 0`). |
| The total and the requested page go out together | `apps/api/tests/unit/eventService.test.ts`, `bookingService.test.ts` | `reads the total and the requested page at the same time` and `asks for a page once more only when it was past the end`; the bookings twins are `asks for the total and the page at the same time` and `asks for a second page only when the requested one was past the end`. Both pairs assert the page was requested before the count settled — sequential code cannot do that — and the clamp still lands on the last page. |
| The request log cannot carry a body, a token or an email, and samples only the boring lines | `apps/api/tests/unit/requestLog.test.ts` | `cannot log a body or an authorization header, because it never reads them` (a request carrying all three logs none of them), `samples uneventful reads, and never samples a slow one`, `never samples a write or a refusal`, and `is mounted by the app and carries the real response through` (a real `401` names `route: "/api/auth/login"` and omits the credentials). |
| An organizer cannot mutate another organizer's event (IDOR) | `apps/api/tests/unit/eventRoutes.test.ts` and `eventService.test.ts` | Routes: `gets 403 on update, add-seats and delete, and changes nothing` asserts `[403, 403, 403]`, three `FORBIDDEN` codes, the row byte-identical, and `updateCalls === 0` / `addSeatsCalls === 0`. Service: `refuses organizer B on organizer A's event with 403 and writes nothing`. |
| Ownership is checked before body validation, so a stranger learns nothing | `apps/api/tests/unit/eventService.test.ts` | `checks ownership before it validates the body, so a stranger learns nothing`; the route equivalent is `is still refused when organizer B's request body is invalid`. |
| A platform ADMIN may mutate an event it does not own | same files | Service: `lets a platform ADMIN mutate an event they do not own`; routes: `is allowed when the platform ADMIN acts on the same event`. |
| Booking decrements and inserts atomically, with no oversell window | `apps/api/tests/unit/bookingRepository.test.ts` | `decrements and inserts in a single statement, with no transaction` (`expect(calls).toHaveLength(1)`) and `guards the decrement with the bookable event and the available seats` (the SQL text must contain `UPDATE events`, `seats_available = seats_available -`, `seats_available >=`, `starts_at >`, `INSERT INTO bookings`, `price_paise *`; the params must bind the event id, user id, ticket count and clock). The fake Prisma's `$transaction` throws, so reaching for one fails the test. |
| The idempotency key rides in that same statement, so the index can refuse a replay | same file | `carries the idempotency key in the same insert, so the index can refuse a replay` and `binds null when the caller sent no key, so nulls never collide`; the replay read is pinned by `reads the booking the caller already made under this key` and `answers null when the key has never been seen`. |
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
| The daily prune deletes only rate-limit windows, older than the cutoff, in one bound statement | `apps/api/tests/unit/rateLimitPrune.test.ts` | `deletes from one table in exactly one statement`, `prunes on window_start, with the cutoff bound as a parameter`, `returns the number of rows the statement deleted` — the table-name assertion is a regex over `FROM`/`JOIN`/`INTO`/`UPDATE`, so a second table in that statement fails the spec. |
| An unknown email does the same password work as a wrong password, and answers identically | `apps/api/tests/unit/login.test.ts`, `authRoutes.test.ts` | `does one real password verification for an unknown email, exactly as for a wrong password` (one `verifyPassword` call, asserted as work rather than milliseconds) and `rejects an unknown email and a wrong password identically` (status, body and headers). The HTTP twin in `authRoutes.test.ts` pins that a malformed address at login is still `401`, never `400`. |
| A crawler that does not run JavaScript still receives the real head, the sitemap and the card | `apps/web/tests/staticHead.test.ts`, `crawlerAssets.test.ts`, `ogImage.test.ts` | `carries the complete Open Graph card`, `writes a real description under 160 characters`, `lists the three public pages plus the nine real event pages`, `never lists a page that needs a session`, `is a real PNG, exactly 1200 by 630`. These read the built/served files, not a rendered DOM, which is the only claim that means anything to a non-JS crawler. |
| A route's head does not leak into the next route | `apps/web/src/lib/documentMeta.test.ts`, `useDocumentMeta.test.tsx` | `restores the baseline it started from`, `applies on mount and restores on unmount` — the failure this prevents is a page inheriting the previous page's title and canonical after client-side navigation. |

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

What is **not** present at commit `6b62370` is an automated integration test that
performs those parallel requests. `apps/api/tests/` contains only `support/` and
`unit/`; there is no `tests/integration` directory, and the CI workflow that does
exist (`.github/workflows/ci.yml`) is hermetic — it runs the suites, both type
checks, the build and the docs link check, and opens no database socket. The policy
that integration specs belong in CI is documented in
`decisions/phase-3-schema-and-migration.md` and `docs/PLAN.md` D6, but the suite
itself has not been committed. The same is true of the "double cancel" live
sequence (`200` then `409` with seats restored once): it is recorded in
`decisions/phase-6-bookings.md`, and its rule is unit-tested, but no committed
test fires two HTTP calls.

The two claims added by the scaling tranche carry the same kind of limit, stated
where they are claimed: the cache hit is proven against an injected `HttpCache`,
because node has no `caches.default`, and the Worker's real cache store is only
observable in production; the request log is proven against its `write` seam, and
whether the line reaches Workers Logs is a platform fact read back with
`wrangler tail`.

## 9. Findings

### 9.1 Compared with `docs/HANDOFF.md`

`HANDOFF.md` predates the phase-10 gap closure. Where it disagrees with this run,
the difference is explained rather than hidden.

| Handoff claim | This run | Verdict |
| --- | --- | --- |
| 633 tests: 375 API + 258 web | 427 + 312 = 739 | **stale**: the API count moved +52 (phase 11 and phase 12), the web count +54 for the SEO pass — §2.3 has the arithmetic |
| 29 API test files, 25 web test files | 31 and 35 | **stale**: `requestLog.test.ts` and `httpCache.test.ts` arrived in phase 12, and ten SEO spec files in phase 11; the API count is 29 + 2 |
| Both `tsc --noEmit` clean | both exited 0 with no diagnostics | correct |
| Web JS ~415 kB (122 kB gzip) | 420.46 kB (123.66 kB gzip) | stale: the head, the meta module and the SEO copy added ~5 kB |
| CSS ~72 kB (14.5 kB gzip) | 72.19 kB (14.64 kB gzip) | consistent with the approximation |
| Fonts 184 kB | 184,540 bytes across five `.woff2` files | correct |
| Hero art 455 kB | `hero.png` is 455,205 bytes | correct |
| Nine seeded events in four cities, one sold out | live `/api/events?pageSize=48` returned `meta.total = 9`, cities Jaipur 6 / Mumbai 1 / Bengaluru 1 / New Delhi 1, and `GP-FOUNDERS-TABLE` at `0/120`; the QA runs had left `GP-NEON-NIGHTS` at 237/240 and `GP-RAJASTHAN-DERBY` at 499/500 | correct |

### 9.2 Discrepancies and defects found

1. **No integration suite, though CI is a real gate.** `.github/workflows/ci.yml`
   runs the two suites, both typechecks, the production build and the documentation
   link check on every pull request, and `main` is protected behind two required
   checks (`docs/CI.md`). What it does **not** run is anything that touches a
   database: `apps/api/tests/` still contains only `support/` and `unit/`, there is
   no `tests/integration` directory, and the integration job described in D6 is not
   written. The unit evidence above is real; the automated concurrency test still
   does not exist in this checkout.
2. **No coverage command.** D24 says CI "typecheck + lint + unit tests +
   coverage", but no package script produces coverage and no workflow consumes
   it. Not measured in this report.
3. **Booking's literal 20-attempt budget is not counted by a local test.** The
   route tests prove the limiter is called per user, that a refusal is 429 with
   `Retry-After`, that an invalid count is charged and that a replay is not; the
   number 20 is the `BOOK_LIMIT` constant in `apps/api/src/app.ts`. The
   20-then-21st behaviour is recorded as a live verifier result in
   `decisions/phase-6-bookings.md`, not as an in-repo test.
4. **The gzip figures now agree.** The previous version of this item quoted
   122.21 kB / 14.57 kB and 121,037 B / 14,493 B while §4 quoted 123.66 kB /
   122,499 B for the same files; the §4 numbers were the ones measured on this
   machine, and this item was the stale copy. This run measures 123.66 kB
   (122,499 B by `gzip -c`) and 14.64 kB (14,561 B), and §4 says the same.
5. **Only the events router writes `Cache-Control`.** The summary of the change
   says per-user and mutating routes answer `private, no-store`; that is true of
   `GET /api/events/mine` and the four event writes, where the directive is set
   before the auth guard. The booking and auth routes set no directive at all, and
   the live probe in §5 shows `GET /api/bookings/me` with no `Cache-Control`. It is
   not exploitable — a conforming shared cache must not reuse an authenticated
   response (RFC 9111 §3.5), and `POST` is not cacheable without explicit
   directives — but the header is weaker than the description suggests. This
   report and `API.md` §2.5 describe what the code does, not the summary.
6. **`s-maxage` disables `stale-while-revalidate`.** The public header advertises
   both, but the effective TTL is 30 seconds: RFC 9111 gives `s-maxage`
   proxy-revalidate semantics and Cloudflare's cache-control reference says it
   disables the revalidation token, which the Workers Cache API ignores anyway.
   The code records this beside the constant (`c0748aa`) rather than extending the
   TTL on paper; `API.md` §2.5 tells a client to assume 30 seconds, not 90.
7. **The replay is scoped to `(user, key)`, not to the event or the body.** The
   lookup runs before the event id is read, so reusing a key on a different event
   returns the booking that key already made. That is the correct idempotency
   semantic for a key — one key names one operation — but a client that reuses a
   key by accident gets a `201` for an operation it did not just ask for. `API.md`
   §9.1 states it; a client that wants a second booking must send a second key.
8. **Two charges a replay avoids, and two it does not.** A replay served by the
   lookup spends no budget and runs no SQL. A malformed key is charged before its
   `400`, and the losing side of a race has already paid its attempt before its
   insert was refused. The distinction is asserted, not assumed: `bookLimiter.keys`
   is empty in the replay spec, one key in the malformed-key spec, and one key on
   each first attempt.
9. **No flaky test was observed in this run.** All 66 files passed once, with no
   retries and no skipped tests. One green run cannot prove the absence of
   flakiness; the only timing-sensitive files are the jsdom component tests that
   use fake timers or user-event (12.20 s for 312 web tests), and none failed or
   warned.

### 9.3 Closed by the phase-10 gap closure

The fixes below are in `9fe0c2d..cb2481f` and green in this run; they were deployed then, and the
current version `8e456fd8-c853-4e97-97e8-5d48083ff9cd` still carries them. Each claim was re-checked
against the deployed Worker for this report, not just against the fakes:

```text
$ curl -s -X PUT $BASE/api/events/not-a-uuid -H "authorization: Bearer $TOKEN" \
       -H 'content-type: application/json' -d '{"name":"x"}'
404 {"error":{"code":"NOT_FOUND","message":"No such event."}}
$ curl -s -X DELETE      $BASE/api/events/not-a-uuid -H "authorization: Bearer $TOKEN"
404 {"error":{"code":"NOT_FOUND","message":"No such event."}}
$ curl -s -X POST        $BASE/api/events/not-a-uuid/add-seats -H "authorization: Bearer $TOKEN" \
       -H 'content-type: application/json' -d '{"seats":1}'
404 {"error":{"code":"NOT_FOUND","message":"No such event."}}
$ curl -s -X POST        $BASE/api/events/not-a-uuid/book -H "authorization: Bearer $TOKEN" \
       -H 'content-type: application/json' -d '{"tickets":1}'
409 {"error":{"code":"EVENT_NOT_BOOKABLE","message":"This event is not bookable."}}
$ curl -s -X POST $BASE/api/auth/register -H 'content-type: application/json' \
       -d '{"email":"not-an-email","password":"Gatepass#2027"}'
400 {"error":{"code":"VALIDATION","message":"Email is not valid.","fields":{"email":"is not a valid email"}}}
$ curl -s -X POST $BASE/api/auth/login -H 'content-type: application/json' \
       -d '{"email":"not-an-email","password":"Gatepass#2027"}'
401 {"error":{"code":"INVALID_CREDENTIALS","message":"Invalid email or password."}}
```

The last line matters as much as the fifth: login stays `401` and stays
indistinguishable from a wrong password, which is what keeps the register-only
check from becoming an account oracle. `GET /api/events/:id` still answers `404`
for a malformed id and the catalogue still reads `meta.total = 9`.

1. **A malformed id on the three event write routes was a 500.** `PUT`,
   `DELETE` and `add-seats` passed the raw `:id` to Postgres and the `uuid` cast
   error became `500 INTERNAL_ERROR`. Fixed in `619c5a2` by refusing the shape
   in `requireMutableEvent` before the store (the same `404 NOT_FOUND` /
   "No such event." the by-id read already used), tidied in `a061c83` into one
   shared `assertEventId`. Pinned in `9fe0c2d`: six specs, three naming their
   route, on `findByIdCalls === 0`. The bookings routes deliberately keep their
   `409 NOT_CANCELLABLE` / `409 EVENT_NOT_BOOKABLE` for a malformed id — the
   booking statement above is the fresh confirmation.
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
   API tests at that point). `2ed2425` removes the unused `notImplemented()` and
   `BookingQuery`. The live ticket-limit coverage remains in
   `bookingValidation.test.ts` and `bookingRoutes.test.ts` (§6).

The stderr lines printed during the API run are expected, not failures: the
`errorMapping` tests deliberately throw a fake connection string to prove it is
not echoed, and the fail-open tests deliberately reject a counter and log
`rate limit counter unavailable; allowing request`. Those messages come from the
code under test, and both files passed.

### 9.4 Closed by the phase-11 hardening pass

| Gap | What closed it | Evidence |
| --- | --- | --- |
| `rate_limit_windows` was never pruned | A Cloudflare Cron Trigger (`17 3 * * *`) on the same Worker runs one `DELETE` of windows older than 24 h. GitHub Actions and Neon `pg_cron` were rejected — the first is a second scheduler for one statement, the second only runs while a scale-to-zero compute is awake. | `1d26be0` (red) → `a455178` (green) → `7214e30` (docs, `docs/OPERATIONS.md` §6.5). The live deploy printed `schedule: 17 3 * * *`. The local `scheduled` endpoint was exercised and returned `{"outcome":"ok","noRetry":true}` — on the *failure* branch, because Neon DNS was down on this machine; the success branch is covered by the unit spec and the compiled bundle, and this report says so rather than implying a live prune ran. |
| An unknown email answered faster than a wrong password | Login now verifies PBKDF2 against a fixed dummy record when the email is unknown, so both failures do the same work and return the identical `401`. | `562ec0a` (red: `expected "vi.fn()" to be called 1 times, but got 0 times`) → `5c9a48d` → `77da6be` (docs). Measured before the change: both paths now ~12.6–13.3 ms of derivation over 15 interleaved samples; the committed spec asserts the call, because a wall-clock assertion in CI is a flake. |
| CI did not exist, so `main` was a convention rather than a gate | `.github/workflows/ci.yml` runs both suites, both typechecks, the production build and a documentation link check on every pull request; `main` requires those two checks, a PR, no force pushes and no deletion — including for the owner. | `feb6d7a` and `5f43edb`; `docs/CI.md` carries the exact `gh api` payload and the read-back command. The workflow's own run is the check's evidence (§CI run `49106567369` failed only because it caught an agent's in-flight red commit, which is what the check is for). |
| The app told a crawler nothing | A real static `<head>` (title, description, canonical, Open Graph, Twitter card, `WebSite` JSON-LD), `robots.txt`, a twelve-URL `sitemap.xml`, a 1200×630 social card rendered from the design tokens, and per-route heads plus `Event` JSON-LD at runtime. | Ten red-first pairs from `a717c89` to `8a82b62`, then two refactors (`63f2e90`, `11caf96`). `docs/SEO.md` states the limitation honestly: social crawlers do not execute JavaScript, so an event link unfurls with the site-level card. |

### 9.5 Closed by the phase-12 scaling tranche

The tranche is `320dc62..7410202`, merged as PR #5 (`6b62370`) and deployed as
`8e456fd8-c853-4e97-97e8-5d48083ff9cd`. Each row is a gap that was real before the
tranche closed it:

| Gap | What closed it | Evidence |
| --- | --- | --- |
| A request left no structured trace, so a support reply had nothing to quote | One JSON line per request, mounted before the body parser: `ts`, `ray`, `method`, `route` pattern, `status`, `ms`, and `code`/`actor`/`role` when present. Only uneventful 2xx GETs under 500 ms are sampled; writes, refusals and slow reads always log. | `320dc62` (red) → `d7b527d` (green). `requestLog.test.ts` (9 specs) proves the shape and the exclusions, and `is mounted by the app and carries the real response through` proves the route pattern survives an error unwinding, which is why `mountRouter` records the mount. |
| A public catalogue view cost two Neon round trips, every view | `caches.default` holds the three public reads under the normalised URL for 30 s; `Authorization` bypasses it, and the event writes and console are `private, no-store`. | `766fe1d`/`88edcac` (red) → `227c23e`/`772d52b` (green); `c0748aa` corrected the comment and the claim: `s-maxage` disables `stale-while-revalidate`, so the TTL is 30 s. Proved by the injected-cache specs in `eventRoutes.test.ts`; the deployed headers are quoted in §5. |
| A retried booking could double-book | Optional `Idempotency-Key` (8–255 characters) with a nullable column and a unique `(user_id, idempotency_key)` index. The replay is a read of the row, answered `201` with `Idempotent-Replay: true` before the rate limiter; a race loser's `23505` is re-read as the replay. | `a80ac85` (red) → `7bca220` (green); the specs are §8's four idempotency rows. The malformed-key `400` was also observed on the deployed Worker: `{"error":{"code":"VALIDATION","message":"The Idempotency-Key header must be 8–255 characters.","fields":{"idempotencyKey":"must be 8–255 characters"}}}`. |
| Every page paid count-then-fetch in series | The total and the requested page are asked for together, clamped on arrival; only a page past the end pays a second read. Meta and clamping are unchanged. | `df49689` (red) → `c98bffd` (green) for the catalogue; `32f7d18` (red) → `bfca496` (green) for `/api/bookings/me`; `7410202` corrected a route spec that had pinned the old read order. §8's "total and page together" row names the assertions. |

The two limits that remain are the same two §8 states: there is still no committed
integration suite, and the cache is still not exercised in node against a real
`caches.default`.

## 10. Reproduction

```bash
# from the repo root; npm needs the repo cache because $HOME is read-only
cd apps/api && npx vitest run
cd ../..
npx tsc -p apps/api/tsconfig.json --noEmit
npm test -w @gatepass/web
npx tsc -p apps/web/tsconfig.json --noEmit
npm run build -w @gatepass/web
node scripts/check-docs-links.mjs
curl -s https://gatepass.goutamkumar-sharmq.workers.dev/api/health
git rev-parse --short HEAD
find apps/api/tests -name '*.test.ts' | wc -l
find apps/web/src apps/web/tests \( -name '*.test.ts' -o -name '*.test.tsx' \) | wc -l
```
