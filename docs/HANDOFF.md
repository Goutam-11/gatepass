# Handoff — start here in a new session

Everything below is what a fresh agent needs. `AGENTS.md` at the repo root is the durable version; this file is the *current* state and the next task. **The next task is the design pass, and the human supplies the reference and the requirements at the start of the session.** Ask for them before designing anything.

## State at handoff

| Item | Value |
| --- | --- |
| Repo | `~/personal-projects/incubyte-assignment/gatepass` → `github.com/Goutam-11/gatepass` (public, 262 commits, `main` clean and pushed) |
| Deployed app | `https://gatepass.goutamkumar-sharmq.workers.dev` — Worker version `b19086a3-31e5-4c62-a8fc-a89575963936`, one host serves SPA + `/api/*` |
| Tests | **443 passing** — 323 API (26 files) + 120 web (11 files); both `tsc --noEmit` clean |
| Build | web JS 343.21 kB (gzip 104.03), CSS 30.49 kB (gzip 6.16); Worker 5.27 MB / 1615 kB gzip, 48 ms startup |
| Done | Phases 0–8: foundation, platform spike, domain, schema, auth, rate limiting, events, bookings, SPA core, organizer console + shared pagination. Phase 8 was QA-reviewed; its three P2s were fixed |
| Next | **Phase 9 — the design pass** (this session), then the finish artifacts (README, screenshots, test report, `prompts/`, CI integration tests) |
| Live catalogue | **exactly six seeded events, zero bookings.** One is deliberately sold out (`GP-FOUNDERS-TABLE`, 0/120), all six have `imageUrl`s and Jaipur venues. `npm run seed` is idempotent; `npm run seed:reset` is destructive and only on the owner's say-so |
| Design state | **No `DESIGN.md` yet.** Tokens are provisional in `apps/web/src/styles.css` (`@theme`: canvas, surface, ink, muted, line, accent, accent-strong, accent-soft, success, danger, radius-card). Booking modal, stepper, success panel and the organizer dialog shell still use raw `slate-*`/`rose-*`/`emerald-*` classes — the design pass replaces them |
| Demo accounts | `organizer@gatepass.dev` / `Gatepass#2027` (owns all six events) and `admin@gatepass.dev` / `Gatepass#2027`. A USER view needs a fresh registration (5/min/IP) |

Everything is functional: router/auth shell, dashboard with URL-synced filters and pagination, booking modal, My bookings with cancel, organizer console with edit/add-seats/delete, shared pagination, all loading/empty/error/403/404/409 states. The design pass does **not** need to add behaviour.

## What the human will supply

Before any design work, collect:

1. **The reference** — a URL, screenshots, a product they like, a brand board, or a written direction. Read it; do not default to generic AI aesthetics.
2. **Requirements** — the taste calls: palette, typography, density (Luma-grade restraint vs BookMyShow density, per D22), target devices, dark mode or not, motion or not, copy changes, must-keep elements, and anything explicitly out of scope.
3. **Any images/brand assets** — where they live, whether they may be committed, and the licence.

If the first message does not contain them, ask one short question and wait. Do not invent a visual direction in the meantime.

## The prompt for the next session

> Continue **Gatepass** at `~/personal-projects/incubyte-assignment/gatepass`. It is an event ticket booking system for the Incubyte assessment. Phases 0–8 are complete, tested (443 tests), deployed at `https://gatepass.goutamkumar-sharmq.workers.dev`, and the repository is clean on `main`.
>
> **Read first, in this order:** `AGENTS.md`; `docs/PLAN.md` §1 (decisions D7, D14, D15, D20, D22, D30), §7 (the UI spec, including the states table §7.5 and pagination/imagery §7.6), §9 Phase 9, §10; `decisions/phase-7-spa-core.md` and `decisions/phase-8-spa-rest.md` (what was built and what was deliberately deferred); then this file.
>
> **Your task: the Phase 9 design pass.** I will give you the reference and my requirements in this session. Do not start until you have them. The app works; make it look and feel like *my* reference without changing what it does. Load the `opendesign` skill first and follow its workflow; use `frontend-design`, `ui-ux-pro-max`, `impeccable` or `design-system` where they genuinely help (reference teardown, critique, token architecture), and `run-opendesign` if you build a preview. The design pass is not a feature pass: no new endpoints, no API changes, no business-rule changes.
>
> **Non-negotiables**
> - Behaviour, error codes and API contracts stay exactly as they are. Booking still needs a session; sold-out and started events stay listed but unbookable with the reason shown; `401` still redirects to `/login?returnTo=<path>`; become-organizer still stores the fresh token; the organizer console still has edit/add-seats/delete with the 400/403/404/409 copy; the shared pagination still works.
> - D7 JWT in `localStorage`; D14 integer paise rendered `₹` `en-IN`; D15 ISO UTC on the wire rendered Asia/Kolkata through `formatIST`; D30 deterministic category placeholder when `imageUrl` is absent or broken; light theme first (D22); INR/IST only, no i18n.
> - All six screens and every state get the treatment: loading, empty, error, 403, 404, sold-out, started, pagination limits, the in-flight dialog, mobile widths. No screen is "later".
> - Accessibility is part of the pass: keyboard operability, visible focus, dialog focus trap + focus return, `aria-describedby`/`aria-invalid` for field errors, contrast, reduced motion if you add motion. These are the known P3s from the Phase 8 QA.
> - Tests must stay green. Tests assert copy and DOM (e.g. `Book tickets`, `Sold out`, `Booking closed`, `Showing 1–12 of 30 events`, `Page size`, `Bookings per page`, `Save changes`). If the design intentionally changes copy or structure, write the test update first in a `test:` commit that says the spec changed, then the design change — do not weaken an assertion to make it pass.
> - Do not run `npm run seed:reset`, delete or book the six seeded events. If you need a populated My bookings screenshot, book and cancel a seeded event with the organizer account (seats return to full; the cancelled booking is permanent but the catalogue stays at six). Never create a disposable event and book it — D31 makes it a permanent seventh event.
>
> **What to design** (current inventory; all under `apps/web/src/`)
> - **Shell** — `components/AppLayout.tsx` (brand, nav, session/role control; §7.1 wants a proper avatar/menu), `components/AuthLayout.tsx`, footer.
> - **Auth** — `routes/LoginPage.tsx`, `routes/RegisterPage.tsx` with field/error states.
> - **Dashboard `/`** — `routes/DashboardPage.tsx`, `features/dashboard/{EventFilters,EventCard,EventImage,DashboardSkeleton,DashboardStates}.tsx`, `components/Pagination.tsx`, `lib/placeholder.ts` (D30 gradients), `lib/format.ts` output.
> - **Booking modal** — `features/booking/{BookingModal,TicketStepper,BookingSummary,BookingSuccess}.tsx` (currently raw slate/rose/emerald; migrate to tokens).
> - **My bookings `/bookings`** — `features/bookings/{BookingsPage,BookingRow,BookingAction,StatusPill,BookingListStates}.tsx`.
> - **Organizer `/organizer`** — `features/organizer/{OrganizerConsole,CreateEventForm,OrganizerEventList,EditEventDialog,AddSeatsDialog,DeleteEventDialog,DialogShell,Field}.tsx` (the table and dialog chrome need the most work).
> - **Global** — `styles.css` (the `@theme` block), `routes/NotFoundPage.tsx`.
> - **`DESIGN.md` (new, root).** D22 says the design pass owns the tokens. Put the direction, palette, type scale, spacing, radii, component states and motion rules there, then make `styles.css` the single implementation of them. Remove the raw `slate-*`/`rose-*`/`emerald-*` usage from the dialogs and booking surfaces; the category placeholder gradients may stay as static Tailwind classes (never build class names dynamically — Tailwind scans source text).
>
> **Known design-pass notes** (from Phase 8 QA — fix or consciously keep)
> - `formatIST` uses `en-GB`, so September renders `Sept`; decide the month style with me.
> - The console is one long page: create form always open, `New event` is an anchor jump, not a modal. Restructure if the reference wants it, but keep every action reachable.
> - The sold-out button reads as plain grey text; the disabled state should be unmistakable.
> - The dialog shell uses `bg-slate-950/60` and `bg-white`; the rest uses theme tokens.
> - Header shows the raw email and a lowercase role badge; §7.1 sketches an avatar menu. A dropdown with Sign out is welcome if it stays keyboard-accessible (and its tests follow).
> - Empty/loading/error panels are functional but plain; the skeleton counts (6 cards, 3 console rows, 4 booking rows) are pinned by tests.
> - Focus trap/return and field-error `aria-describedby` are known gaps (Phase 8 QA P3).
> - A concurrent `404` currently leaves its edit/add-seats dialog open with an error; closing it and showing the list-level message is a design-pass polish.
>
> **Process**
> - Reference teardown → direction (2–3 options if useful) → `DESIGN.md` tokens → primitives → screen by screen → every state + mobile → a11y → screenshots → deploy. Show me the direction on the first screen before rolling it across all six; I want to steer the taste early.
> - Commits: Conventional Commits, explicit-path `git add`, and the shared lock for any parallel agent: `flock .git/gatepass-commit.lock bash -c 'git add <paths> && git commit ...'`. Every AI commit ends with `Co-authored-by: DeepSeek <noreply@deepseek.com>`. Behaviour changes (copy/DOM that tests assert) still follow the red → green → refactor rhythm; pure visual commits can be `feat(web):`/`refactor(web):` with the tests already green.
> - Update D22 in `docs/PLAN.md` with the chosen direction (the reference and its constraints), add the Phase 9 row when the pass is done, and write `decisions/phase-9-design.md` with the reference, the tokens, what changed, and what you consciously did not change.
> - Screenshots: the final set goes in `docs/SCREENSHOTS/` — dashboard, dashboard filtered/empty, booking modal, My bookings, organizer console, edit dialog, mobile (390 px) of the dashboard and console. Use the six-event catalogue. Playwright is available: `import { chromium } from "/home/goutamsharma/open-design/node_modules/.pnpm/playwright@1.60.0/node_modules/playwright/index.mjs"` and launch with `executablePath: process.env.HOME + "/.cache/ms-playwright/chromium-1248/chrome-linux64/chrome"`.
>
> **How to run it**
> ```bash
> npm run build -w @gatepass/web                      # once; wrangler serves dist
> XDG_CONFIG_HOME="$PWD/.wrangler-home" npx wrangler dev --port 8788   # terminal A
> npm run dev:web                                     # terminal B → http://127.0.0.1:5173
> npm test -w @gatepass/web
> npx tsc -p apps/web/tsconfig.json --noEmit
> npm run build -w @gatepass/web
> XDG_CONFIG_HOME="$PWD/.wrangler-home" npm run deploy
> ```
> `$HOME` is read-only: installs use `--cache "$PWD/.npm-cache"`; wrangler needs `XDG_CONFIG_HOME`.
>
> **Definition of done for this session**
> - The reference's direction is visible on every screen and state, including mobile; `DESIGN.md` exists and `styles.css` implements it; no orphaned raw palette in the booking/dialog chrome.
> - `npm test -w @gatepass/web` (120+), `cd apps/api && npx vitest run` (323), both `tsc` clean, `npm run build -w @gatepass/web` succeeds.
> - The deployed Worker is re-deployed, and a browser pass against it shows no page/console errors on the six screens; the six-event catalogue is intact.
> - Screenshots committed, `docs/PLAN.md` D22/Phase 9 updated, `decisions/phase-9-design.md` written, tree clean, pushed to `main`.
> - If time remains, the finish artifacts (README with setup + AI usage, test report, `prompts/` audit, CI integration tests) are the next phase — ask me before starting them; do not pad this session with them.
>
> **Ask me at the start:** the reference (URL/images), the taste calls (palette, type, density, devices, motion, dark mode), whether existing copy may change, whether the console's structure may change, and which assets may be committed.

## Things that will waste your time if you skip them

- **Do not design before the reference arrives.** The previous phases deliberately kept the UI provisional (D22); without the reference you will spend a day polishing a direction the owner did not ask for.
- **Tests pin copy and DOM.** `Book tickets`, `Sold out`, `Booking closed`, `Showing 1–12 of 30 events`, `Page size`, `Bookings per page`, `Event created. <code>`, `You don't manage this event.` and the dialog accessible names are all asserted. Change them intentionally, in a `test:` commit first, or the suite will stop you.
- **Tailwind 4 is CSS-first.** There is no `tailwind.config.js`; tokens live in `apps/web/src/styles.css` under `@theme`, which generates utilities like `bg-canvas`, `text-ink`, `border-line`, `rounded-card`. Dynamic class construction is purged — keep class strings literal. The D30 category gradients in `lib/placeholder.ts` are static literals on purpose.
- **The design pass is not the architecture pass.** `packages/shared`, `react-hook-form` + zod, console pagination past 48, and the CI integration suite are deferred and recorded; do not fold them into the visual work unless the owner asks.
- **The catalogue is the demo.** Six seeded events, zero bookings. A booked event cannot be deleted (D31) and a booking cannot be deleted at all, so never create-then-book a seventh event. `npm run seed:reset` is destructive and needs the owner's explicit say-so.
- **Rate limits are real:** registration 5/min/IP, login 10/min/IP, booking 20/min/user. A screenshot script that logs in repeatedly will trip them; reuse one session.
- **The local Worker needs `apps/web/dist`.** Build the web app once before `wrangler dev`, or the assets directory is missing. `npm run deploy` builds it first.
- **Playwright is not a repo dependency.** Use the absolute module path and the cached Chromium above; do not `npm install` a browser into the repo.
- **The repo is the graded artifact.** No stock photography in the repo, no third-party image services in the placeholder path, no secrets in commits, explicit `git add` paths, and the decision record updated in the same session as the change.
