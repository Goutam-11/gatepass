# Phase 7 — SPA core

**Objective:** put the API in a browser — a router and auth shell, a dashboard whose filters are the URL, a booking modal with a capped ticket stepper, and My bookings — without changing an endpoint.

## Implemented

75 commits in `83580e6..HEAD`: the workspace and its shared plumbing, one seed path, and four feature slices built in parallel by four agents on disjoint files. Every behaviour below has a red commit whose body records the failure that was actually observed.

| Behaviour | Red | Green | Refactor |
| --- | --- | --- | --- |
| Workspace shell (D20) | — | `6a9c637` | — |
| IST + rupee rendering (D14/D15) | `9958cef` | `07cb002` | `6f022ef` |
| Bearer header + one 401 redirect | `4aafeca` | — | — |
| Guarded path through login | `903cdd5` | — | — |
| Assets + deploy build (D2) | — | `7c47485` | — |
| D19 seed | — | `1162542` | `3cc29ab` (`seed:reset`) |
| Dashboard filters → URL (D21/D28) | `e0dd021` | `847e2a3` | `81883ff` |
| Cards, D30 placeholder, disabled reasons | `223c4c2` | `eed407b` | `2d33a91`, `9d76a20` |
| Dashboard loading/empty/error | `b8b5eba` | `4e93a62` | `aad83d0` |
| Dashboard pagination | `cbddddc` | `6d587b5` | — |
| Booking dialog shell | `e0b5358` | `3170d60` | `55563da` |
| Stepper cap `min(10, seatsAvailable)` | `d425a1d` | `f7ccc19` | `38a3c66` |
| Price each + live paise total | `02e469b`, `b94c9b6` | `6c82614` | `e005de0` |
| Confirm → success → /bookings | `2c119cc` | `1d37f89` | `61742e5` |
| Inline 409 / 429 / generic failures | `2c4dbc8` | `3bb6008` | `ff427d5` |
| Closed reasons on the confirm button | `75fa561` | `2ab6db6` | `c6c2215` |
| Bookings rows (§7.3) | `9324934` | `81aaf2b` | `535eb29` |
| Cancel only when cancelable | `f723262` | `acb2799` | `6ae1716` |
| Cancel, refetch, NOT_CANCELLABLE | `72c8e54` | `795d254` | `24b04ca` |
| Bookings states (§7.5) | `4842900` | `6a6671c` | `16382c2` |
| Bookings pagination | `d8df6fb` | `0ede937` | `068fee4`, `de162e0` |
| Organizer role gate (D10) | `ac8a193` | `67c92e9` | `617ada5` |
| Create form: IST ← wall clock, ₹ → paise | `3f26190` | `57f132d` | `38a8052` |
| Create success + cache invalidation | `b8b5eba` | `1c905e6` | `0281662` |
| Create refusals by code and field | `757c3bf`, `076fef3` | `7e6271e` | `2726d26` |
| Organizer events list | `f800f16` | `c80678e` | `23b2dcc` |
| "1 event", not "1 events" | `96e0a58` | `29edfc8` | `abfbf9c` |

Files: `apps/web/**` (Vite config, `src/{api,auth,components,lib,routes,features}/**`, `tests/setup.ts`), `scripts/seed.mjs`, root `package.json`, `wrangler.jsonc`. **No file under `apps/api/` changed** — the phase proved the endpoint contract was sufficient.

What the browser does:

- **Auth shell.** Register and login call `POST /api/auth/{register,login}`, store `{ token, user }` under `gatepass.session.v1` (D7) and send `Authorization: Bearer` on every request. A guard `401 NOT_AUTHENTICATED` clears the session and replaces the location with `/login?returnTo=<path+query>`; a failed login is `INVALID_CREDENTIALS` and stays on the form. `POST /api/auth/become-organizer` replaces the stored token — the old one still claims `USER`, so a UI-only role change would 403 on create.
- **Dashboard `/`.** Six-column-free grid of cards from `GET /api/events`; `imageUrl` at `aspect-video` with `object-cover`, and an `onError`/absent fallback to the deterministic category gradient (D30). Filters `q, venue, category, from, to, minPrice, maxPrice` are debounced (text) or immediate (chips/date/price) and written to the URL; `page`/`pageSize` are URL-synced too. A view is shareable and survives reload. Sold-out and started events stay listed with a disabled button that names the reason (`Sold out` wins over `Booking closed`). Loading is six skeleton cards; empty is the copy plus `Clear filters`; error is fixed copy plus `Retry` — never the server's message.
- **Booking modal.** `role="dialog"`, labelled by the event; stepper bounded by `min(10, seatsAvailable)` in the component and again on the server; live `Total ₹`. A `409 EVENT_NOT_BOOKABLE` renders inline and keeps the form; success replaces the body with `Booked. N tickets for …` and `View bookings`.
- **My bookings `/bookings`.** Newest first, `{ data, meta }` envelope, URL-synced page size; `Cancel` only while `confirmed` and `startsAt > now`; `409 NOT_CANCELLABLE` becomes `This booking can no longer be cancelled.`; cancelled rows say when; a missing event row says `This event was removed.`.
- **Organizer `/organizer`.** A `USER` sees `Become an organizer`, which calls D10 and reveals the console without a reload. `ORGANIZER`/`ADMIN` get the minimal Phase 7 slice: a create form (the journey needs it) and a read-only list of the caller's events. Edit, add seats and delete remain Phase 8 by design.

## Issues

**1. The fixture catalogue needed a destructive path, which is a decision, not a script detail.**
The deployed database held 22 ad-hoc events and 23 bookings from Phases 5–6. D31 makes a booked event undeletable and bookings have no delete endpoint, so no amount of API calls can produce the six-event demo the phase is judged on. `npm run seed` alone only adds six rows to the pile. The owner explicitly approved a one-off reset, so `npm run seed:reset` deletes **every booking and every event** on the target database before seeding; it is a separate npm script, prints what it is about to delete, and is the only destructive code path in the repo. Run once: 28 events / 23 bookings → 6 / 0. The 182 historical users remain (no user was deleted). This is the D19 seed doing what the API cannot, and it is recorded in D19 and here rather than hidden in a one-off SQL prompt.

**2. Parallel agents share one git index, and `git add` is not a lock.**
Four agents committed concurrently behind a `flock` around `add + commit`; that serialises the commit itself, but it cannot stop an agent's broad `git add` from staging a file another agent was still writing. It happened once: `b8b5eba` (organizer's create-success red) also carried 64 lines of the dashboard's state tests. Nothing was lost — the file is intact and was extended later — and no history was rewritten. The lesson is in the commit's shape rather than in a revert: the dashboard's third cycle reads red (`b8b5eba`) → green (`4e93a62`) → refactor (`aad83d0`), which is the right rhythm with a misleading author. The next multi-agent phase should run `git diff --cached --name-only` before every commit and treat a file outside the slice as a stop signal.

**3. Three red commits needed a truthful correction.**
`b94c9b6` adds an import the price red used but did not import; `076fef3` adds `within` to a field-error assertion; `84317ac` moves a list-refetch assertion out of a success test that had no list query yet. Each follow-up commit records the real failure and says it corrects the previous red. No `--amend`, no rewrite: a red that fails for the wrong reason is corrected in the open.

**4. The 409 copy names the seats the dialog opened with.**
`Only 37 seats left — adjust your tickets.` is rendered from the `event` prop. If 34 seats were sold between opening the card and confirming, the server refuses with `EVENT_NOT_BOOKABLE` and the number in the sentence is the client's stale belief, not the server's truth. The refusal is correct and the form stays usable; only the count can be optimistic. The clean fix is for the dashboard to render the modal from the query cache (so a refetch updates the prop), which is Phase 8 work because the success path already invalidates `["events"]`.

**5. Text filters debounce with `replace`, chips push.**
Typing must not create a history entry per keystroke, so the debounced text write uses `replace: true`; chip/date/price/page changes push. Consequence: on a freshly loaded `/`, typing a search replaces the `/` entry, so Back leaves the site rather than clearing the box. `Clear filters` exists for that. Back/forward between chip states and reload of `?q=…&page=…` were verified in a real browser.

**6. `wrangler dev` now needs a built SPA.**
`assets.directory` must exist before the Worker starts, so a clean clone runs `npm run build:web` once before `npm run dev:api`; `npm run deploy` builds it automatically. Vite serves the SPA on `:5173` and proxies `/api` to the Worker on `:8788`, which keeps development same-origin in behaviour (D2). Verified: `curl :5173/api/health` answered from the local `workerd`, and the SPA index was served from both `:5173` and `:8788`.

**7. Two pagination bars, one wire vocabulary.**
The dashboard's `Pagination` and My bookings' `PaginationBar` share `PAGE_SIZE_OPTIONS` numbers but not code. Their labels differ deliberately (`Page size` vs `Bookings per page`), yet the window maths is duplicated. Consolidating into `components/` is Phase 8 work; the shared `plural` helper already keeps the one-row copy identical.

**8. Small deviations, stated rather than buried.**
`packages/shared` was not created: the web app carries its own wire types in `apps/web/src/api/types.ts`, so a reviewer runs one build, not two. The create form is a controlled `useState` form, not `react-hook-form` + zod (§10's default); Phase 7 has one form and eight fields. Phase 8 then shipped the console as controlled forms too, so the extraction moved to the Phase 9 refactor — recorded here and in `phase-8-spa-rest.md` rather than silently dropped. Both are noted in PLAN §10.

## Decisions

- **The phase adds a minimal organizer create slice.** The DoD's browser journey includes "create", while §7.4's full console is Phase 8. `/organizer` is role-gated now, a `USER` gets the D10 promotion, and an organizer can create and see their events; edit/add-seats/delete are deliberately absent.
- **`seed:reset` is destructive and separate.** `npm run seed` is safe forever; replacing the catalogue requires typing the other script name. This is the one place the repo writes outside the API's inventory door, and it is an operator action on a demo database, not a request path.
- **The URL is the filter source of truth.** Inputs are drafts; the debounced write and the API call read from `useSearchParams`, so reload, share and Back all agree. Defaults (`page=1`, `pageSize=12`) are omitted from the URL rather than written.
- **`min(10, seatsAvailable)` lives in one predicate on each side.** `bookingGate` in the modal and `assertBookRequest` + the conditional `UPDATE` on the server; the client is a courtesy, the server is the rule.
- **One `formatIST` and one `formatINR`.** The client never calls `new Date(...).toLocaleString()` or divides paise anywhere else; the IST rollover and en-IN grouping each have one home and one test file.
- **Server copy never reaches the DOM.** `{ error: { code, message } }` is parsed into `ApiError` and every screen maps the code to its own sentence; a 500's message could name internals.
- **Booking requires a session, the catalogue does not.** A signed-out `Book tickets` sends the visitor to `/login?returnTo=<the filtered dashboard>` instead of failing at the modal.
- **Types are local for now.** `packages/shared` is deferred rather than half-built; the API is still the only validator.

## Verification

Local:

```
npm test -w @gatepass/web                 → 78 passed (9 files)
npx tsc -p apps/web/tsconfig.json --noEmit → clean
npm run build -w @gatepass/web            → dist/index.html 0.62 kB
                                            dist/assets/index-*.css 29.93 kB (gzip 6.04)
                                            dist/assets/index-*.js  334.62 kB (gzip 102.40)
cd apps/api && npx vitest run             → 323 passed (26 files)
```

The web suite is 78 specs: the three required behaviours (stepper upper bound, sold-out/started disabled states, filter → URL sync) plus the shell, the 409/429 paths, the bookings cancel rule, the organizer gate and every loading/empty/error panel. All of them stub the network at the API module, `fetch`, or the `book` prop; none opens a socket.

Production deploy `6c4c27c7-86eb-401f-93c3-78a8ff259774` (re-deployed after the final copy fix), bundle 5.27 MB / 1615 kB gzip, startup 36 ms:

```
GET /                    → 200 text/html, the built index
GET /bookings            → 200 text/html, same index (SPA fallback)
GET /api/events          → 200 { data: [...], meta: { …, total: 6 } }
GET /api/health          → 200 { ok: true, db: "ok", … }
```

Browser journey, Chromium 1248 through Playwright, first against `:5173` and then against the deployed Worker, **zero page errors and zero console errors** in every run:

```
register journey.<stamp>@gatepass.dev → landed on /
Organizer → Become an organizer        → header role changed to organizer
create GP-JOURNEY-<stamp> (Hawa Mahal Heritage Walk, 19 Jun 2027, ₹499 × 40)
search Hawa Mahal → Book tickets → + → 2 tickets → Total ₹998 → Confirm
→ Booked. 2 tickets for Hawa Mahal Heritage Walk. → View bookings
My bookings → row: 2 tickets · ₹998, Confirmed → Cancel → Cancelled on 12 Dec
```

A second, single-session run on the final deploy (`6c4c27c7`) repeated the whole path with a unique event name: register `final.<stamp>@gatepass.dev` → become organizer → create `GP-AMBER-<stamp>` (Amber Fort Sound & Light, 15 Aug 2027, ₹799 × 60) → search → book 3 for ₹2,397 → My bookings → cancel → sign out. The dialog showed `Total ₹2,397`, the row read `3 tickets · ₹2,397` then `Cancelled on 12 Dec` and `Showing 1–1 of 1 booking` (the singular fix, live). With no session, `/bookings` redirected to `/login?returnTo=%2Fbookings`. The dashboard then read `Showing 1–6 of 6 events`, and all six images reported `naturalWidth > 0`.

The D19 seed ran before the journey and `seed:reset` ran after it, so the final catalogue is exactly the six seeded events, all with `imageUrl` and Jaipur venues, and `GET /api/events` reports `total: 6`. The reset also removed the journey's event and its cancelled booking, which is the only way to undo a booking under D31.

## Next

**Phase 8 — SPA rest.** The full organizer console (edit, add seats, delete with `409 EVENT_HAS_BOOKINGS`), a shared pagination component, `packages/shared` + the zod vocabulary, and the CI integration spec for parallel booking. Then Phase 9: `opendesign` pass (the tokens are provisional by D22), screenshots, README, prompts audit.

Open items carried forward:

- The 409 seat count can be stale (Issue 4); render the modal from the query cache.
- Two pagination bars (Issue 7); one component.
- `packages/shared` and `react-hook-form` + zod (Issue 8).
- The organizer console's Phase 8 actions.
- Integration tests in CI on the `test` branch.
