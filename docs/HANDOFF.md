# Handoff — start here in a new session

Everything below is what a fresh agent needs. `AGENTS.md` at the repo root is the durable version; this file is the *current* state and the next task. Phase 9 (the design pass) is complete; **the next task is the finish artifacts** — the human decides when to start them.

## State at handoff

| Item | Value |
| --- | --- |
| Repo | `~/personal-projects/incubyte-assignment/gatepass` → `github.com/Goutam-11/gatepass` (public, `main` clean and pushed) |
| Deployed app | `https://gatepass.goutamkumar-sharmq.workers.dev` — Worker version `1521960e-d19c-4312-9b51-4836afc05105`, one host serves SPA + `/api/*` |
| Tests | **624 passing** — 368 API (29 files) + 256 web (25 files); both `tsc --noEmit` clean |
| Build | web JS 393.46 kB (gzip 115.66), CSS 68.23 kB (gzip 14.02); fonts 184 kB self-hosted, hero art 455 kB; Worker 5.3 MB / 1616 kB gzip |
| Done | Phases 0–9: foundation, spike, domain, schema, auth, rate limiting, events, bookings, SPA core, organizer console, **design pass** |
| Next | **Phase 10 — the finish artifacts**: README (setup + AI usage), test report, `prompts/` audit, CI integration tests. Ask before starting |
| Live catalogue | **exactly nine seeded events across four cities (Jaipur ×6, Mumbai, Bengaluru, New Delhi), two cancelled bookings.** `GP-FOUNDERS-TABLE` is deliberately sold out (0/120), all nine have `imageUrl`s, and every offerable event is back at full seats (both browser runs booked and cancelled); `GP-NEON-NIGHTS` 237/240 and `GP-RAJASTHAN-DERBY` 499/500 keep the seats earlier demos left, because the seed never rewrites inventory. The three other cities give the hero's city rotation real inventory behind every name it types. The cancelled bookings are what makes the calendar screenshot show a confirmed and a cancelled chip. `npm run seed` is idempotent; `npm run seed:reset` is destructive and only on the owner's say-so |
| Design state | **`DESIGN.md` exists and is the contract**; `apps/web/src/styles.css` is its only implementation. No raw `slate-*`/`rose-*`/`emerald-*`/`bg-white` anywhere in the UI. The approved prototype lives in `opendesign/mockups/box-office/` and is the reference for any new screen |
| Demo accounts | `organizer@gatepass.dev` / `Gatepass#2027` (owns all nine events, across four cities) and `admin@gatepass.dev` / `Gatepass#2027`. A USER view needs a fresh registration (5/min/IP) |

Everything is functional: router/auth shell, dashboard with URL-synced filters and pagination, booking modal, My bookings with cancel, organizer console with edit/add-seats/delete, shared pagination, all loading/empty/error/403/404/409 states — now in the “box office” visual language.

## What Phase 9 actually shipped

- **One direction, iterated over three owner rounds.** `opendesign/mockups/box-office/` is the approved prototype (top bar, hero, clip-path ticket cards, event page, calendar, full footer) with live accent/density/corner controls. Directions B and C were built and dropped; the reasoning is in `decisions/phase-9-design.md`.
- **`apps/web/src/styles.css` is the token layer**: top bar, hero, clip-path ticket, footer, calendar, event page, console primitives — plus the `@theme` colours, type, radii, shadows and easing every page consumes.
- **The flows the owner changed**: booking moved from a modal onto **`/events/:id`**, and My bookings opens as a **calendar** with a list toggle. The dashboard card's sleeve and CTA both link to the event page.
- **Two additive API changes**, both authorised: `GET /api/events/:id` (D32) and `category` on the bookings' event block (so the calendar legend describes real data). No existing route, status or error code moved.
- **a11y**: `useFocusTrap` (focus in, Tab wrap, return, preferred target), `aria-invalid`/`aria-describedby` wired by `Field`, a full-page menu with `aria-expanded` + scroll lock + focus return, visible focus rings, `prefers-reduced-motion` guard.
- **Screenshots** — `docs/SCREENSHOTS/01–13`, captured against the deployment with zero console errors.

## Non-negotiables (unchanged)

- Behaviour, error codes and API contracts stay exactly as they are. Booking still needs a session; sold-out and started events stay listed but unbookable with the reason shown; `401` still redirects to `/login?returnTo=<path>`; become-organizer still stores the fresh token; the organizer console still has edit/add-seats/delete with the 400/403/404/409 copy; the shared pagination still works.
- D7 JWT in `localStorage`; D14 integer paise rendered `₹` `en-IN`; D15 ISO UTC on the wire rendered Asia/Kolkata through `formatIST` (three-letter months, `Sep` not `Sept`); D30 deterministic category placeholder when `imageUrl` is absent or broken; light theme only; INR/IST only, no i18n.
- Tests pin copy and DOM (`Book tickets`, `Sold out`, `Booking closed`, `Confirm booking`, `Save changes`, `Event created. <code>`, `You don't manage this event.`, `Showing 1–12 of 30 events`, `Page size`, `Bookings per page`, `seats 37/240`). Change them intentionally, in a `test:` commit that says the spec changed — never weaken an assertion to go green.
- Do not run `npm run seed:reset`, delete or book the nine seeded events (the three non-Jaipur ones exist so the city rotation has inventory). If a screenshot needs a booking, book and cancel it with the organizer account (seats return; the cancelled booking stays).
- Accessibility is part of the definition of done, not a follow-up.

## The prompt for the next session

> Continue **Gatepass** at `~/personal-projects/incubyte-assignment/gatepass`. Phases 0–9 are complete, tested (449 tests), deployed at `https://gatepass.goutamkumar-sharmq.workers.dev`, and the repository is clean on `main`.
>
> **Read first, in this order:** `AGENTS.md`; `DESIGN.md`; `docs/PLAN.md` §1 (D22), §7 (the UI spec), §9, §10; `decisions/phase-9-design.md`; then this file.
>
> **Your task: Phase 10 — the finish artifacts.** Ask me before starting; do not pad it with design work.
> - **README** — what it is, how to run it from a clean clone (install with `--cache`, `.env`, migrate, seed, build, `wrangler dev`), the demo accounts, the test commands, the deploy command, and an honest **AI usage** section that points at `prompts/`.
> - **Test report** — 449 tests by suite and file, what each layer proves, the rate-limit and concurrency evidence, and the known ceilings from `AGENTS.md`.
> - **`prompts/` audit** — one raw export per session, a README table mapping session → work, and the `Co-authored-by:` trailers agreeing with it.
> - **CI integration tests** — the reserved Neon `test` branch, migrations in CI, and the integration suite that D24 promised.
>
> **Constraints:** no feature or design changes; keep the nine-event catalogue intact; Conventional Commits with explicit `git add` paths and the shared lock (`flock .git/gatepass-commit.lock bash -c '…'`); every AI commit ends with `Co-authored-by: DeepSeek <noreply@deepseek.com>`.

## Things that will waste your time if you skip them

- **Tailwind 4 is CSS-first.** There is no `tailwind.config.js`; tokens live in `apps/web/src/styles.css` under `@theme`, which generates utilities like `bg-canvas`, `text-ink`, `border-line`, `rounded-card`. Dynamic class construction is purged — keep class strings literal. The component classes (`card`, `btn btn-primary`, `field`, `chip`, `pill`, `perf`, `quilt-strip`, `skeleton`, `rise-in`, `dialog-in`, `ticket-peel`) are defined in the same file; use them rather than re-deriving a button.
- **The audit trail is the deliverable.** Every behaviour is three commits (`test:` red → `feat:` green → `refactor:`), and every decision lives in `docs/PLAN.md` + `decisions/`. A session that only edits code is a failed session.
- **The design pass is not the architecture pass.** `packages/shared`, `react-hook-form` + zod, console pagination past 48, and the CI integration suite are still deferred; do not fold them into unrelated work unless the owner asks.
- **Rate limits are real:** registration 5/min/IP, login 10/min/IP, booking 20/min/user. A script that logs in repeatedly trips them; reuse one session.
- **The local Worker needs `apps/web/dist`.** Build the web app once before `wrangler dev`, or the assets directory is missing. `npm run deploy` builds it first.
- **Playwright is not a repo dependency.** Use the absolute module path (`/home/goutamsharma/open-design/node_modules/.pnpm/playwright@1.60.0/node_modules/playwright/index.mjs`) and the cached Chromium (`~/.cache/ms-playwright/chromium-1248/chrome-linux64/chrome`); do not `npm install` a browser into the repo.
- **`$HOME` is read-only for installs**, and `/tmp` is a tmpfs with a user quota: a few long sessions of browser screenshots can fill it (`EDQUOT`), after which *no process can start*. Clear `/tmp/dsh-workspace-changes-*` and `/tmp/playwright*` if commands suddenly fail with `UNKNOWN error, write`.
- **Do not run two front-end processes at once.** Phase 9 lost a session to two prototypes + two reskin agents + a preview server on a 7.5 GB machine.
- **The repo is the graded artifact.** No stock photography in the repo, no third-party image services in the placeholder path, no secrets in commits, explicit `git add` paths, and the decision record updated in the same session as the change.
