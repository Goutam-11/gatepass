# Handoff — start here in a new session

> **Historical snapshot.** This file records the state at the 2026-12-13 00:23 handoff, before the
> submission package was written. Its figures (633 tests, three deviations) are what was true then. For
> the current state read [`../README.md`](../README.md) and [`TEST-REPORT.md`](TEST-REPORT.md); for what
> changed since, the commits after `04ea870`.

`AGENTS.md` at the repo root is the durable rulebook; this file is the *current* state and the
next task. **The build is done. The next task is the submission package**: a production-facing
README, the `docs/` set it maps to, the raw `prompts/` session exports, and a test report.

## State at handoff

| Item | Value |
| --- | --- |
| Repo | `~/personal-projects/incubyte-assignment/gatepass` → `github.com/Goutam-11/gatepass` (public, `main` clean and pushed) |
| Deployed app | `https://gatepass.goutamkumar-sharmq.workers.dev` — Worker version `428bb2f8-d2dd-44b8-be46-30ee25a66201`, one host serves the SPA + `/api/*` |
| Tests | **633 passing** — 375 API (29 files) + 258 web (25 files); both `tsc --noEmit` clean |
| Build | web JS ~415 kB (122 kB gzip), CSS ~72 kB (14.5 kB gzip); fonts 184 kB; hero art 455 kB |
| Catalogue | **nine seeded events in four cities** (Jaipur ×6, Mumbai, Bengaluru, New Delhi), one deliberately sold out (`GP-FOUNDERS-TABLE`, 0/120) |
| Demo accounts | `organizer@gatepass.dev` / `Gatepass#2027` · `admin@gatepass.dev` / `Gatepass#2027` — the seed reads both from `SEED_ORGANIZER_PASSWORD` / `SEED_ADMIN_PASSWORD` |
| Design | `DESIGN.md` is the contract; `apps/web/src/styles.css` is its only implementation; approved prototype in `opendesign/mockups/box-office/` |
| Screenshots | `docs/SCREENSHOTS/01…19` (dashboard, filtered, empty, event page, booking success, calendar, list, console, edit dialog, login, mobile ×3, date picker, console filter, admin console) |
| Decisions | `docs/PLAN.md` (D1–D33) and `decisions/phase-*.md` |

Everything works: auth, catalogue with city/category/date/price filters and pagination, event
page that owns the booking form, My bookings as a calendar plus list, organizer console with
edit/add-seats/delete, admin console across the whole catalogue, rate limiting, and every
loading/empty/error/403/404/409 state.

## What the assessment actually asks for (read the PDF, not the memory)

`../Event Ticket Booking System Incubyte Assessment.pdf` — the deliverables section, verbatim:

> - A comprehensive `README.md` that includes: a clear explanation of the project; detailed
>   instructions on how to set up and run the project locally (**both backend and frontend**);
>   **screenshots** of the final application in action; and the mandatory **“My AI Usage”** section.
> - A **test report** showing the results of the test suite.
> - Put your **AI chat history in a `prompts/` folder at the root of your repository, exactly as
>   your tool exports or saves it** (`.md`, `.json`, `.jsonl`, `.txt`), or as public share links.
>   Include **every session** used on this assessment. **Do not summarise, edit or convert it** —
>   summarised or edited history may lead to immediate rejection. You may redact credentials,
>   personal information and local file paths.
> - *(Optional, brownie points)* A link to the deployed app.

And the **“My AI Usage”** section must state: which AI tools, **how** they were used, and a
**reflection** on the impact. Co-authored-by trailers are mandatory on AI-assisted commits and are
already present (`Co-authored-by: DeepSeek <noreply@deepseek.com>`).

Two honest deviations that the README **must** explain rather than hide:

1. **Event write endpoints are “Admin only” in the brief.** The build implements **ownership**
   (D11): an ORGANIZER writes only their own events, an ADMIN writes any. That is why
   `POST /api/events` requires `ORGANIZER|ADMIN` while `PUT/DELETE` check the owner. Say so, and
   say why (an organizer marketplace is the product this became).
2. **`GET /api/events/:id`, `?city=` and `GET /api/geo` are additions** beyond the brief (D32,
   D33), authorised by the owner during the design pass. Document them as additions with their
   rationale, not as if the brief asked for them.

## The prompt for the next session

> Continue **Gatepass** at `~/personal-projects/incubyte-assignment/gatepass`. The build is
> complete — 633 tests green, deployed, `main` clean. **Your task is the submission package**, not
> code: a production README, the `docs/` set it maps to, the raw `prompts/` exports and a test
> report. Read `AGENTS.md`, this file, `docs/PLAN.md` §1 (D1–D33), `DESIGN.md` and the assessment
> PDF first.
>
> **1. `README.md` (root, user-facing).** Written for a reviewer who has ten minutes:
> - what Gatepass is, who it is for, a 3–5 line pitch and the deployed URL up top;
> - a screenshot gallery from `docs/SCREENSHOTS/` (embedded, with one-line captions and a link to
>   the full set) — dashboard, event page, calendar, console, admin console, mobile;
> - **quick start** that actually works from a clean clone, backend **and** frontend:
>   `npm install --cache "$PWD/.npm-cache"`, `.env` keys (`DATABASE_URL`, `DIRECT_URL`,
>   `JWT_SECRET`), `npx prisma migrate deploy`, `npm run seed`, `npm run build:web`,
>   `XDG_CONFIG_HOME=… npx wrangler dev --port 8788`, `npm run dev:web`, and the test commands;
> - the demo accounts and what each role sees;
> - **architecture in one screen** (SPA + one Worker + Neon, the `node:http` bridge, the atomic
>   booking CTE) with links into `docs/`;
> - the two honest deviations above (ownership vs admin-only; the three additions);
> - **“My AI Usage”** — tools used (DeepSeek via this harness; Playwright for QA), *how* (TDD
>   red/green pairs, parallel sub-agents with disjoint write scopes, screenshot-based review
>   loops, the bugs AI introduced and how they were caught), and a real **reflection** (what it
>   accelerated, where it went wrong — a rail shipped then thrown away, a state-reset bug, a
>   driver 500 the fakes hid);
> - a **docs map**: a table linking every file under `docs/` and `decisions/` with one line each.
>
> **2. `docs/` (linked from the README).** Write these, in this voice, from the actual code:
> - `docs/API.md` — every endpoint: method, path, auth, role, query params, request/response
>   JSON with a real example, every error code with its status and when it fires, the
>   `{ error: { code, message, fields? } }` envelope, the rate limits (register 5/min/IP,
>   login 10/min/IP, booking 20/min/user, counted in Postgres, fail-open), and the
>   `GET /api/geo` header contract;
> - `docs/ARCHITECTURE.md` — request path from the browser to Express-on-Workers, the adapters
>   (`worker.ts`, Node, Vercel), the repository/service/domain split, the single-statement
>   booking CTE and why (no interactive transactions on the Neon HTTP adapter), the city column,
>   and the web app's layers (router → query → features → components → tokens);
> - `docs/DATA-MODEL.md` — tables, columns, constraints, the ownership rule, the delete rules;
> - `docs/TESTING.md` — how to run each suite, what each layer proves, the fakes, and the
>   evidence for the hard claims (concurrent booking, double cancel, rate limits);
> - `docs/OPERATIONS.md` — deploy, secrets, migrations (including the DNS probe and the Neon MCP
>   fallback), rollbacks, and the `/api/health` output.
> Keep `docs/PLAN.md` and `decisions/*` as they are: they are the engineering record, and the
> README should *point* at them rather than duplicate them.
>
> **3. `prompts/` at the repo root — every session, raw.** The harness stores this project's
> history at
> `~/.dsh/sessions/--home-goutamsharma-personal-projects-incubyte-assignment--/<session-id>/session.v4.jsonl.zstd`.
> Decompress each with `zstd -d` (or `zstdcat`) into `prompts/<session-id>.jsonl` — **verbatim,
> no editing, no summarising, no conversion**. Add `prompts/README.md` mapping each session to
> what it produced (phase, commits, notable decisions), and state there that the only redactions
> are credentials, personal paths and email addresses, which the brief explicitly allows. Do not
> delete or merge sessions, and do not paste a summary anywhere in the folder.
>
> **4. `docs/TEST-REPORT.md`.** The actual last run: 633 tests (375 API / 258 web), the file
> counts, `tsc` clean, the build sizes, the deploy version, and a table of what each suite pins
> (auth, rate limits, ownership/IDOR, booking concurrency, cancellation, filters/pagination, the
> UI states). Re-run both suites fresh before writing it and paste the real numbers.
>
> **Constraints**
> - This is a documentation pass: no behaviour, copy or API changes. If a doc reveals a real
>   defect, report it and ask before fixing.
> - Do not run `npm run seed:reset`, do not delete or book the seeded events.
> - Commit per artifact (`docs(readme):`, `docs(api):`, `docs(prompts):` …), explicit `git add`
>   paths, `flock .git/gatepass-commit.lock`, and the `Co-authored-by: DeepSeek
>   <noreply@deepseek.com>` trailer, because these commits are AI-assisted too.
> - Finish with both suites green, `git status` clean, and `main` pushed. Then tell the owner the
>   submission is ready, with the README link and the prompts folder listing.

## Things that will waste your time if you skip them

- **The brief's `prompts/` rule is strict.** “Do not summarise, edit or convert it.” A tidy
  markdown digest is a rejection risk. Copy the `.jsonl` files as they are, then explain them in
  `prompts/README.md`.
- **`$HOME` is read-only for installs** and `/tmp` is a tmpfs with a user quota: a long session
  of browser screenshots can fill it (`EDQUOT`) and then *no process starts*. Clear
  `/tmp/dsh-workspace-changes-*` and `/tmp/playwright*` if commands fail with `UNKNOWN error,
  write`.
- **Do not run two front-end processes at once.** A session was lost to two prototypes + two
  agents + a preview server on a 7.5 GB machine.
- **Playwright is not a repo dependency.** Use
  `/home/goutamsharma/open-design/node_modules/.pnpm/playwright@1.60.0/node_modules/playwright/index.mjs`
  and `~/.cache/ms-playwright/chromium-1248/chrome-linux64/chrome`.
- **`wrangler` needs `XDG_CONFIG_HOME="$PWD/.wrangler-home"`**, `npm` needs
  `--cache "$PWD/.npm-cache"`, and the local Worker needs `apps/web/dist` built first.
- **The deployed Worker must keep working while you write docs.** Do not redeploy for
  documentation changes — docs do not touch the Worker, and `npm run deploy` rebuilds the SPA.
- **The repo is the graded artifact.** No secrets, no stock photography beyond the seeded
  `imageUrl`s, no third-party image services, explicit `git add` paths.
