# Phase 9 — the design pass

**Objective:** make Gatepass look and feel like the owner's reference without changing what it
does. No new endpoints, no business-rule changes, no API contract changes. Every screen and
every state gets the treatment, including mobile widths.

## The reference and what it actually said

The owner supplied a brand board plus three product references and a written direction:

| Source | What it contributed |
| --- | --- |
| Homecourt footer (brand board) | cream body, periwinkle band, hot-pink **script** wordmark, deep teal structure, patchwork-quilt strip, orange accent |
| YowTix dashboard | left-navigation product shell, dense event cards with a category tint, a strong primary pass card |
| Justice Tour mobile cards | the date **stamped on the artwork**, ticket-shaped surfaces, soft layered depth |
| Booking-schedule screen | column rules, compact event chips, a calendrical rhythm |
| Written direction | “modern and best for event ticket booking”; **sideways nav on large screens with the logo bottom-left**, and a **floating bottom nav** on mobile |

The taste calls the owner made in the kick-off round: modernised (not literal) reference
palette; display grotesque plus a script wordmark; modern-dense information; light theme only;
**expressive motion**; copy and structure may change if a test is updated first, in its own
`test:` commit.

## Direction: “box office”

Three complete prototypes were built from one shared brief (`opendesign/mockups/BRIEF.md`),
each with live controls for accent, density, radius and nav placement:

- **A — Box office** (cream paper, teal ink, pink stamp, perforated ticket stubs)
- **B — Glass at dusk** (frosted layers over a periwinkle dusk gradient)
- **C — Quilt poster** (craft-brutalist blocks, ink borders, patchwork artwork)

**A was chosen and implemented.** Reasons, stated plainly: it keeps the reference's *material*
(paper, ink, stamp, quilt) without turning the product into a brand poster; it survives six
screens of forms, tables and dialogs, where B's glass and C's 2px rules both start fighting the
content; and it is the only one where the six seeded photographs still lead the page rather than
the ornament. B and C remain in `opendesign/mockups/` as the road not taken.

## The design system

`DESIGN.md` (repo root) is the contract; `apps/web/src/styles.css` is its only implementation.
`opendesign/design-systems/gatepass/` holds the portable tokens, the rules and the mark.

- **Palette.** `canvas #f7f1e5` · `surface #fffcf6` · `ink #16211f` · `teal #1d4744` ·
  `accent #d63b78` · `peri #b9c7e8` · `orange #ed7a3f` · `lime #c9d98c`, plus success/danger/
  warning washes. No pure white, no pure black. The accent is a *fill or a mark*, never small
  text on cream — white-on-pink and pink-on-white both fail AA at the sizes we use.
- **Type.** Bricolage Grotesque (display, `opsz` axis), Instrument Sans (UI), Kaushan Script
  (wordmark only). All three self-hosted as latin + latin-ext woff2 pairs under
  `apps/web/public/fonts/` — the latin-ext subset is what carries `₹` (U+20B9). No runtime CDN,
  no `@fontsource` dependency, ~184 kB total, preloaded in `index.html`.
- **Shape.** Cards 18px, panels 14px, controls 10px, chips fully round. Two shadows only:
  a 1px hairline and one 44px lift.
- **The signature.** `.perf` — a dashed tear with two canvas-coloured notch holes punched into
  the card edge. It separates a ticket's body from its stub and appears nowhere a tear would be
  meaningless.
- **Motion.** Card lift + 1.035 artwork zoom, a staggered 8px grid entrance, a 220ms spring
  dialog, a 1.5s skeleton sweep, and exactly one flourish: `ticket-peel` on a successful
  booking. Everything collapses to 1ms under `prefers-reduced-motion`.

## What changed, screen by screen

| Screen | Change |
| --- | --- |
| **Shell** | 248px rail with `Discover` / `Manage` groups, an active teal pill, a 6px quilt stripe on its inner edge, and the wordmark pinned bottom-left. Session email + lowercase role badge became an avatar menu (keyboard reachable, Escape returns focus). Teal footer band with a quilt strip. Under 1024px: sticky top bar and a floating blurred bottom nav. |
| **Dashboard** | Display title, search field with icon, category chips carrying their tint as a legend, date and price as inline selects, and ticket-stub cards: stamped date, category tag, perforated tear, price + scarcity + one action. Skeleton, empty and error states rebuilt around the same card. |
| **Booking modal** | Token scrim and cream panel, event in display type, 44px stepper, dashed rule, total at 26px tabular, full-width Confirm. Focus is trapped and returned. A sold-out or started event can no longer be confirmed *and* looks blocked. |
| **My bookings** | Ticket-stub rows: tinted thumbnail derived from the event code, code chip, event + date, tickets and total in tabular figures, status pill, quiet Cancel. A cancelled stub is retired to the canvas but still readable. |
| **Organizer console** | Display header, `New event` as a real primary action, the always-open create form on a card, and the table in a panel with a `surface-2` header, a seat-utilisation bar (the `seats 37/240` text is kept verbatim for the spec) and `btn-xs` row actions. |
| **Dialogs** | One shell for edit / add seats / delete: ink scrim, cream card, spring entrance, icon Close, focus trapped and returned, preferred initial focus (the delete confirmation still opens on `Keep event`). |
| **Auth** | Split layout: teal brand panel with quilt motif and wordmark; the form on cream. Field labels, error panels and full-width primary buttons match the app. |
| **404** | Display treatment and the quilt footer, so a dead end still reads as Gatepass. |
| **Field errors** | `Field` now clones its control to add `aria-invalid` and `aria-describedby` pointing at the error/hint ids, so no form can wire half of it. |

## What did **not** change

- No file under `apps/api/` was touched. Every endpoint, status code and error body is identical.
- The six seeded events, their images and their seat counts are untouched (one booking was made
  and cancelled during the browser pass; seats returned to full, as D31 intends).
- Behaviour: booking still needs a session, sold-out and started events stay listed and
  unbookable with the reason, `401` still redirects to `/login?returnTo=…`, become-organizer
  still stores the fresh token, the console still does edit/add-seats/delete with the
  400/403/404/409 copy, pagination is still URL-synced.
- Copy that the tests pin: `Book tickets`, `Sold out`, `Booking closed`, `Confirm booking`,
  `Save changes`, `Event created. <code>`, `You don't manage this event.`,
  `Showing 1–12 of 30 events`, `Page size`, `Bookings per page`, `No events match those filters.`
  Three deliberate spec changes were made, each in its own `test:` commit first:
  1. `formatIST` renders September as `Sep`, not `Sept` (three-letter months everywhere).
  2. The card's single meta string became a stamped date plus separate venue and time lines.
  3. The booking dialog's start time is a `<time dateTime>` element beside the venue, not one
     concatenated sentence.

## Issues

**1. The session's Node processes exhausted the host.** Two prototypes, two reskin agents and a
Vite preview server were running concurrently on a 7.5 GB machine; the harness lost the ability
to spawn processes and the work had to be finished serially, one test run at a time. Nothing in
the repository was corrupted — the crash happened between commits, and the tree was inspected
and continued from, not reverted. The lesson is recorded rather than hidden: the design pass has
no reason to run more than one front-end process at a time.

**2. The bag of screens was larger than one pass.** Booking + My bookings and the organizer
console were split between two agents with disjoint write scopes and one visual brief; the shell,
dashboard, auth, 404 and the token layer were done in the main session. Both agents produced work
that needed one integration fix each (a spec-string split in the booking dialog, and the console
table's structure), which is the cost of parallel reskins.

**3. Token migration is not free of judgement calls.** The footer's periwinkle did not survive as
a surface colour; it became a supporting accent, because a periwinkle large area on cream reads
cold against the warm paper. The quilt strip survived only as a divider and a rail edge — never
behind text. The accent was darkened from the board's `#e9558c` to `#d63b78` so 14px semibold
link text clears AA on cream; the board's pink is still used as decorative fill.

**4. `formatIST` had to be rewritten, not re-localed.** Switching to `en-US` gives `Sep` but
`Feb 14, 2027`; switching to `en-GB` gives the right order but `Sept`. The formatter now reads
day/month/year parts from one `en-US` part list and joins them in IST order, so the two
requirements cannot drift apart again.

## Decisions

- **D22 is now concrete:** “box office”, cream/teal/pink, Bricolage + Instrument Sans + a script
  wordmark, light theme, tokens owned by this pass. PLAN D22 and §9 are updated in the same
  session.
- **Self-hosted fonts, latin + latin-ext.** A CDN link would have been one line; it would also
  have been a runtime dependency on a third party and a flash of fallback text. The ext subset is
  not optional — it is where `₹` lives.
- **Screenshots are of the deployed Worker,** not of a local build, because the definition of
  done is “a browser pass against the deployment shows no errors”.
- **A blocked action looks blocked.** Striped fill, dashed border, lock icon, the reason as the
  label. The Phase 8 QA note that the sold-out button read as plain grey text is closed here.

## Verification

| Gate | Result |
| --- | --- |
| `npm test -w @gatepass/web` | **126 passed** (12 files) — 120 existing + the month spec, the focus trap (5) and the dialog anatomy spec |
| `cd apps/api && npx vitest run` | **323 passed** (26 files), untouched |
| `tsc --noEmit` (web + api) | clean |
| `npm run build -w @gatepass/web` | 362.85 kB JS (108.75 kB gzip), 42.71 kB CSS (9.15 kB gzip) |
| Deploy | Worker `6ec1d5a0-be06-4501-9613-737f4de0980e`, 5268.64 KiB / 1615.08 KiB gzip, 68 ms startup |
| Browser pass against the deployment | `/`, `/?category=concert`, `/?q=zzzz-nothing`, the booking dialog and its success state, `/bookings` (confirmed then cancelled), `/organizer`, the edit dialog, `/login`, and 390px dashboard + console — **zero page or console errors** |
| Catalogue | six events before and after; `GP-NEON-NIGHTS` at `240/240` after the book-and-cancel; one cancelled booking remains as evidence |

Screenshots: `docs/SCREENSHOTS/01…12` (dashboard, filtered, empty, booking modal, booking success,
My bookings, cancelled booking, organizer console, edit dialog, login, mobile dashboard, mobile
console).

Commits, in order: `196e795` (month spec, red) · `407753d` · `3e5eb10` (focus trap, red) ·
`d45e84f` · `348cd23` (card anatomy, red) · `fdc1658` (shell + dashboard) · `e231e93` (auth + 404) ·
`96233d2` (prototypes, design system, DESIGN.md) · `7afddf1` (dialog anatomy, red) · `d3d6f6c`
(booking + My bookings) · `df7f97e` (organizer console + dialogs) · `e3e298d` (opening-focus
preference) · plus the docs and screenshot commits that close the phase.

## What the next session should not redo

The direction is settled; re-litigating it wastes the pass. If a future phase adds a screen
(dark mode, a second locale, an event detail page), it inherits `card` / `btn` / `field` / `chip` /
`pill` / `perf` and the token layer — it does not get a new palette or a second type family.

