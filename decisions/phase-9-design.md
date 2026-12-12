# Phase 9 — the design pass

**Objective:** make Gatepass look and feel like the owner's reference without changing what it
does. The pass ended up changing two flows on the owner's instruction — the booking form moved
from a modal onto the event page, and My bookings gained a calendar — plus one additive API
endpoint they authorised, `GET /api/events/:id` (D32). Everything else is chrome.

## The reference, in three rounds

The owner supplied a brand board and three product references, then steered twice after seeing
the prototypes. All three rounds are part of the brief; the record keeps them in order because
each one reversed a decision from the one before it.

| Round | What arrived | What it changed |
| --- | --- | --- |
| 1 | Homecourt footer (brand board), YowTix dashboard, Justice Tour mobile cards, a booking-schedule screen, and a written direction: “modern, best for event ticket booking; sideways nav on large screens with the logo bottom-left, floating bottom nav on mobile” | The palette, the ticket card, the density, and a **side rail** shell |
| 2 | Five more references — three site footers, a stickers-on-black contact sheet, and the Zenwood pill navigation — plus: *“the side nav is not good, let it be top bar and a menu button on mobile that opens in full page; use clip-path to create the ticket shape, not stacked shapes; I need a very complete footer; a hero section on the dashboard”* | The rail died. Top bar + full-page mobile menu, hero, `clip-path` tickets, full footer |
| 3 | *“booking happens on a new page: clicking the card goes to the event's own page with the image large; My bookings should be a calendar with small event cards like the reference; show the organizer page and make it better”* | The modal died. Event page owns booking, calendar bookings, console summary |

Directions **B (glass at dusk)** and **C (quilt poster)** were built, reviewed and dropped when
the owner chose to keep the box-office theme only. Their folders are gone; the reasoning survives
here: B's glass fights six screens of forms, and C's 2px rules fight the photographs.

## Direction: “box office”

A beautifully printed ticket, re-set for screen. Cream paper, deep teal ink, one hot-pink stamp,
dates punched into the artwork, cards cut along a perforation, and a footer that actually ends
the page.

**Palette** — `canvas #f7f1e5` · `surface #fffcf6` · `ink #16211f` · `teal #1d4744` ·
`accent #d63b78` · `peri #b9c7e8` · `orange #ed7a3f` · `lime #c9d98c`, plus success/danger/
warning washes. No pure white, no pure black. The accent is a *fill or a mark*, never small text
on cream — white-on-pink and pink-on-white both fail AA at our sizes.

**Type** — Bricolage Grotesque (display, `opsz` axis), Instrument Sans (UI), Kaushan Script
(wordmark and the one script word in the hero). Self-hosted as latin + latin-ext woff2 pairs in
`apps/web/public/fonts/`; the **latin-ext subset is what carries `₹`** (U+20B9), so it is not
optional. No CDN, no `@fontsource`, ~184 kB, preloaded from `index.html`.

**Shape** — cards 18px, panels 14px, controls 10px, chips fully round. Two shadows: a 1px
hairline and one 44px lift. `border-radius` rounds the painted background while `clip-path` cuts
the silhouette, so a ticket keeps soft corners *and* real notches.

**Motion** — one flourish per interaction, nothing decorative: hero artwork at rest, card hover
lift 3px with a 1.035 artwork zoom, staggered 8px grid entrance, a 220ms spring dialog, a 1.5s
skeleton sweep, and `ticket-peel` once on a successful booking. Everything collapses to 1ms under
`prefers-reduced-motion`.

## The system, in files

- `DESIGN.md` — the contract: palette roles, type scale, spacing, radii, component states,
  motion, accessibility commitments.
- `apps/web/src/styles.css` — the only implementation. `@theme` tokens plus component classes:
  `topbar`, `status-chip`, `nav-pill`, `account-chip`, `hero*`, `ticket*`, `perf-line`,
  `site-foot`/`foot-*`, `cal*`, `side-*`, `event-*`, `book-panel`, `stat-row`, `ev-table`,
  `chip`, `pill`, `field`, `btn*`, `quilt-strip`, `skeleton`, `dialog-in`, `rise-in`.
- `opendesign/design-systems/gatepass/` — the portable tokens, the rules and the mark.
- `opendesign/mockups/box-office/` — the approved prototype this app was ported from, plus
  `assets/hero.png` and its brief.

## What changed, screen by screen

| Screen | Change |
| --- | --- |
| **Shell** | Rail → **sticky top bar** (status chip · centred nav pill with the script wordmark · session chip). Under 1024px a `Menu` button opens a **full-page menu**: numbered links, session, socials, Escape/Close, focus trap, body scroll lock, focus returned to the trigger. Every page ends in the **full footer** — quilt strip, teal block (brand, blurb, address, four socials, three link columns, decorative newsletter), legal row with payment marks, and a band carrying place/currency/timezone. |
| **Dashboard** | Opens with a **hero**: eyebrow, display headline with the season pass in script, dek, two actions, three season stats, and the generated Jaipur collage floating on a wash. Then `Upcoming events` with the search/venue/chips/date/price toolbar and the **clip-path ticket grid** — stamped date, category tag, perforated tear, price + scarcity + one action. |
| **Event page** (`/events/:id`) | New. Large photograph, category · code, display title, date/venue, derived prose, *What's included* / *Good to know*, venue card with a real Maps link, organiser card, and the **booking form itself** in a sticky right rail (stepper, live total, 409 inline, success with `View bookings`), with cancellation and share beside it and “More this season” below. |
| **My bookings** | List → **calendar** by default: month grid, category-coloured chips, today ring, muted out-of-month days, month switcher, Calendar/List toggle, status filter, and a selected-booking panel with `Code / Tickets / Paid` + `View event` + `Cancel`. The list view survives the change; pagination and `Bookings per page` stay under both. |
| **Organizer console** | Summary tiles (Events · Seats offered · Seats left · Average price — all derived from `/mine`), a search + category/status bar, and a table with thumbnails, two-line dates, seat bars, status pills and `Edit / Add seats / Delete`. Create stays a real form in its own card. |
| **Auth + 404** | Split brand panel and the 404 treatment, in the same language. |
| **Field errors** | `Field` clones its control to add `aria-invalid` and `aria-describedby`, so no form can wire half of it. |

## The one API addition

`GET /api/events/:id` (D32) — public, one event, `404 NOT_FOUND` (`"No such event."`) when it
does not exist, past and sold-out events included. It exists **because the event page needs one
row**, not a page of the catalogue: without it the page would have to fetch 48 events and find
its own. Registered after `/search` and `/mine` so the `:id` parameter cannot shadow them; the
route spec asserts exactly that.

The 404 reuses the resource's existing `NOT_FOUND` code rather than inventing `EVENT_NOT_FOUND`:
`PUT` and `DELETE` already pin that code, and a second code for the same condition would be a
lie in the contract. The owner authorised the endpoint explicitly; the pass otherwise made no
API change.

## What did not change

- Booking rules, seat arithmetic, the 429 limits, `401 → /login?returnTo=…`, become-organizer's
  fresh token, the console's 400/403/404/409 copy, and URL-synced pagination are all as they were.
- Copy the tests pin: `Book tickets`, `Sold out`, `Booking closed`, `Confirm booking`,
  `View bookings`, `Save changes`, `Create event`, `Event created. <code>`,
  `You don't manage this event.`, `Showing 1–12 of 30 events`, `Page size`, `Bookings per page`,
  `No events match those filters.`, `No bookings yet.`, `This event was removed.`
- The six seeded events, their images and their seats. The screenshot run books two seats and
  cancels them, so every offerable event is back at full inventory.
- The booking copy did **not** grow facts the wire does not carry. There is no line-up, doors
  time, age limit, organiser biography or refund deadline anywhere on the event page; the prose
  is derived from name/category/venue/start/price/seats, and the info cards state only product
  truths (instant confirmation, a pass in My bookings, ten tickets per booking, free cancellation
  until the event starts, fees included, seats released on cancel).

**Spec changes, each in its own `test:` commit first:** `formatIST` renders `Sep` not `Sept`;
the card's single meta string became a stamped date plus separate venue and time lines; the
booking dialog's start became a `<time dateTime>` element; the event page's booking specs replace
the modal's; My bookings' row specs became chip + panel specs in calendar mode with the row specs
kept for list mode; the console gained summary/filter specs.

## Issues

**1. A rail was built first and thrown away.** Round 1's direction was implemented end to end —
rail, wordmark bottom-left, floating bottom nav, a reskinned dashboard, auth, 404, booking modal
and console — then round 2 removed the rail entirely and round 3 removed the modal. That is the
cost of prototyping against a live build instead of reading the brief: roughly a day of work
discarded. The lesson, written into `HANDOFF.md`: do not implement past the prototype until the
owner has looked at all of it on a real screen.

**2. A session died to process pressure.** Two prototypes, two reskin agents and a Vite preview
server on a 7.5 GB machine exhausted `/tmp` (a tmpfs with a user quota, so writes failed with
`EDQUOT`) and every command stopped starting. Nothing in the repository was corrupted; the work
continued after the owner cleared `/tmp/dsh-workspace-changes-*`. The pass now runs at most three
agents and one server at a time, and the screenshots are captured in one browser.

**3. Parallel agents need sequencing, not just disjoint folders.** The event page could not delete
the booking modal until the dashboard stopped importing it. Left alone, one agent's commit would
have turned `tsc` red for everyone. The captain held the deletion until the dashboard's commit
landed, then released it. Disjoint write scopes were necessary but not sufficient.

**4. The calendar's colours were originally a lie.** The bookings wire type carries no category,
so the first implementation derived chip colours from a hash of the event code while the legend
claimed “Concert / Sports / Theatre / Conference”. Fixed properly rather than cosmetically: the
bookings query now selects `category`, the type carries it, and the legend describes real data.
This is the second additive API change and it is recorded with D32.

**5. The unit fakes hid a live-only 500, and only a probe found it.** After the deploy, `GET
/api/events/does-not-exist` answered `500 INTERNAL_ERROR` instead of `404 NOT_FOUND`. The route
passed the raw id to `findById`, and Postgres rejects a non-UUID string against the `id uuid`
column before the repository can return `null` — a driver error the fake repository could never
reproduce, so 85 specs stayed green. Fixed test-first by making the *store read* the assertion
(“a malformed id never reaches the repository”, via a new call counter on the fake) and guarding
in the service with the uuid helper the booking path already used. `PUT`, `DELETE` and
`add-seats` still 500 on a malformed id; that is pre-existing, unpinned, and now recorded in D32
rather than quietly fixed inside a design pass.

**6. Token migration is not free of judgement.** The board's periwinkle did not survive as a
surface colour — a large periwinkle field reads cold against warm paper — so it became a
supporting accent and the conference tint. The accent was darkened from `#e9558c` to `#d63b78`
so 14px semibold link text clears AA on cream; the board's pink survives as decorative fill and
in the quilt strip.

## Decisions

- **D22 is concrete:** box office, cream/teal/pink, Bricolage + Instrument Sans + a script
  wordmark, light theme, tokens owned by this pass.
- **Top bar over rail.** A rail is a dashboard convention; this product's pages are wide,
  media-led and read top-down, and the reference navigation is a pill bar. The wordmark sits in
  the pill, not in a corner.
- **Booking lives on the event page.** A modal cannot show a poster, a venue, a policy and a
  price at once, and it cannot be linked to. The card is the door.
- **The calendar is the default view of My bookings**, because a booking is a date before it is a
  row — and the reference says so.
- **No invented facts.** Anything the DTO does not carry is absent from the page rather than
  plausible-sounding.
- **Screenshots are of the deployed Worker**, because the definition of done is “a browser pass
  against the deployment shows no errors”.
- **A blocked action looks blocked**: striped fill, dashed border, lock icon, the reason as the
  label. The Phase 8 QA note about the sold-out button reading as grey text is closed here.

## Owner review round — four defects, all fixed test-first

The owner's post-deploy review found four things the pass had missed. Each one is the kind a
green unit suite does not catch on its own:

1. **The search field reset itself mid-word.** The URL→input sync effect depended on the
   *debounced* value, so the instant the debounce fired — before the URL write — it compared the
   still-stale URL against the new value, decided they disagreed, and wrote the old value back
   over the input. Letters appeared, vanished, reappeared; every oscillation was another fetch.
   Fixed with a `written` ref: the URL may only overwrite an input when it disagrees with what
   this hook last wrote (real Back/Forward, a shared link, Clear filters). Debounce 300 → 400 ms.
2. **The grid flashed skeletons on every keystroke.** `placeholderData: keepPreviousData` now
   keeps the previous page mounted (`aria-busy`, 60% opacity) while the next one loads; the
   skeleton is only for a genuine first load.
3. **Native date and price controls.** Chrome's grey calendar and the OS select menu opened over
   cream tickets. Replaced with two themed components — `FilterMenu` (listbox, arrows/Enter/
   Escape/click-outside, focus return) and `DateField` (month calendar with `‹ Month ›`, Monday
   first, Clear) — and the organizer console adopted `FilterMenu` for its category and status
   chips. The console spec had to change role (`combobox` → `button` + listbox) first.
4. **The event page linked a map instead of showing one.** The decorative venue block became a
   lazy Google Maps embed (`output=embed`, no key) with a “Maps loads from Google” caption and an
   `Open in Maps` escape hatch, and the share row gained real Simple Icons marks for WhatsApp,
   LinkedIn and X plus a copy-confirmation state.

## Owner review round two — the codes were lying and cancel was one click

The owner's second review was about honesty and safety, not polish:

1. **“GP-NEON-NIGHTS is the same for my two tickets.”** Correct, and the panel was implying
   otherwise. That is the *event's* code, shared by everybody who books it; a booking carries only
   its UUID and the wire contract has no per-booking code. The panel now shows two labelled rows —
   `Event code` (`GP-NEON-NIGHTS`) and `Booking` (`#3F8A8F85`, the first eight hex characters of
   the id, derived and labelled as a reference, with a unit test). Nothing server-side was invented.
2. **The calendar chip was a text block.** It is now a small card: a 28px sleeve (the event image,
   falling back to the category artwork) beside the name and time, still two-line-clamped, still
   dashed and struck through when cancelled.
3. **A busy day overflowed its cell.** The organizer's own three bookings on 14 Feb pushed a chip
   past the row border. A cell now shows at most two and folds the rest into `+N more`
   (`2 more bookings on 14 February`, keyboard reachable), which switches to List where every
   booking is a row. The count is computed on the filtered set, so it never under-reports.
4. **`View event` and `Cancel` were the same control.** `View event` is now the ink primary and
   `Cancel` the danger, in both the panel and the list.
5. **Cancel fired on one click.** It now opens a confirmation dialog (shared `DialogShell`, moved
   to `components/` with a re-export left in the organizer feature): the event name, `2 tickets ·
   ₹2,998`, `Keep booking` focused first, `Cancel booking` as the destructive action, the dialog
   staying open while the request is in flight, 409 and 500 rendered inline, and the focused
   control handed back on close.
6. **The status filter was still a native select.** It adopted the shared `FilterMenu` like the
   dashboard's, with the spec's role changing from `combobox` to `button` + listbox first.

One more owner request landed on the event page: a signed-in visitor now sees
`You already have 2 tickets for this event · ₹2,998 paid` above the stepper, with
`View in My bookings`, and can still book more. It reads the existing bookings endpoint
(page 1, 48 rows) under its own query key so the panel's invalidation refreshes it; a longer
history could under-report, which is recorded rather than hidden.

## Owner review round three — the hero was a flyer, not a product

The owner's last note was the sharpest: the hero read `Feb–Apr 2027 · six events`, “Six nights
out”, the venue line-up and three derived counts — i.e. it advertised *this week's catalogue*
and would be wrong next week. “That's not right, it should be more about the platform.”

The hero is now platform copy with no query behind it: eyebrow `The city's ticket desk`,
“Find your next / night out in the *pink city*.”, a dek about what Gatepass does, and three
promises instead of numbers (`Seats held instantly`, `Free cancellation`, `INR, all fees in`).
The CTAs grew to 52px and are cut as tickets — a `clip-path` notch into each side, ink fill for
`Browse events`, surface fill with a drop shadow for `My bookings` — and the card's `Book tickets`
CTA took the same shape at small scale so the language is consistent. The dek also lost a
duplicate phrase: the eyebrow and the old dek both said “ticket desk”, and the spec change to
shorten it was committed red-first.

## Owner review round four — the last native controls

The create/edit forms still opened operating-system UI: Category dropped a blue
system `<select>` over the cream card and `Starts at (IST)` was a native
`datetime-local` (its picker also cannot be styled). Both are now themed:

- **`SelectField`** — a `.field`-shaped trigger (same height, border, radius and
  focus ring as a text input) opening the shared listbox surface, with the
  `aria-invalid`/`aria-describedby` that `Field` clones forwarded onto the
  button.
- **`DateTimeField`** — one popover holding the shared `MonthCalendar` plus hour
  and minute lists; it reads and writes the same local-IST `YYYY-MM-DDTHH:mm`
  string, so `istDateTime.ts` and the API contract are untouched, and an
  off-grid prefilled minute (19:37) survives a day change rather than rounding.
- **`Pagination`**'s `Page size` / `Bookings per page` followed, completing the
  sweep — there is no `<select>` or `type="date"` left in the product.

Two defects fell out of that work, both caught by looking rather than by tests:

1. **A popover opened past the fold.** In the create card the date/time picker
   ran off the bottom of the window with no internal scroll. Fixed generally:
   `placePopover(triggerRect, popoverHeight, viewportHeight)` (a pure function
   with its own spec) decides above/below, `usePopoverPlacement` measures in a
   layout effect and re-measures on scroll/resize, and every popover caps its
   height to the room on its side and scrolls. Verified at 1440×1000,
   1440×700 and 390×844, including hour 23.
2. **Focusing the panel scrolled the page.** `panel.focus()` made the browser
   scroll the newly-flipped popover into view, jumping the page ~300px. All four
   popovers now focus with `preventScroll`.

## Owner review round five — multi-city, for real

The owner’s last instruction was the largest: *“let different city names appear letter by letter,
and let the location be fetched and the venue added automatically by that, but changeable”*. A
rotating city name is a promise of inventory, so the product became genuinely multi-city rather
than a cosmetic loop:

- **`events.city` is a column.** Migration `20261212171612_add_event_city` adds it nullable,
  backfills from each venue’s last comma segment (`btrim(split_part(venue, ',', -1))`, clamped to
  80 chars), then sets it `NOT NULL` and indexes `(city, starts_at)`. All six events backfilled;
  the seed states `Jaipur` explicitly so the demo cannot drift.
- **The API derives it.** `city` is optional on create/update (derived from the venue when
  absent, re-derived when a patch moves the venue, clamped to 80), is on every DTO and the
  booking’s event block, and `GET /api/events?city=` is an exact case-insensitive filter that
  composes with the rest.
- **`GET /api/geo`** returns the visitor’s `{city, region, country}` from Cloudflare’s
  `CF-IPCity`/`CF-Region`/`CF-IPCountry` headers, nulls when absent, `private, max-age=60`, no
  token, no IP. On workers.dev only the country arrives until the zone’s **Managed Transform
  “Add visitor location headers”** is switched on — so the chip honestly reads `All times IST`
  today and will start naming the city the moment that toggle is on, with no code change.
- **The hero types the cities that have events**, letter by letter (70ms in, 1.8s hold, 40ms out),
  starting from the detected city when it has any; one city renders static, none falls back to
  “Find your next night out.”; reduced motion is static; the `<h1>` keeps a stable screen-reader
  name while the animated span is `aria-hidden` and the line is width-reserved so nothing jumps.
- **A `City` filter** joins the toolbar, URL-synced as `?city=`, options from the catalogue. The
  detected city is preselected *without* being written to the URL, and never when it has no
  events.
- **The venue prefill**: a pristine new-event form fills `Venue` from the detected city, says so
  (`From your location — edit freely.`), and yields the moment the organizer types — including a
  city that resolves late, and a field they cleared.

## Owner review round six — admin scope, a bigger catalogue, and the city without a domain

1. **The admin role had no UI.** `GET /api/events/mine` filtered by `organizerId`, so the seeded
   admin — who owns nothing — saw an empty console while the API let them edit and delete
   anything (D11). `mine` now returns the whole catalogue for an ADMIN and only their own for an
   ORGANIZER; the console badges it (`Admin · all events`), attributes the seat total to
   `across all organizers`, and gives an empty platform its own `No events on the platform yet.`
2. **Seeds for the other cities.** Three events joined the six Jaipur ones — Mumbai, Bengaluru,
   New Delhi — so the hero's rotation has real inventory: nine events, four cities, one seed run
   (idempotent; seats untouched).
3. **The city works without a domain.** Cloudflare's managed transform needs a zone, and
   `*.workers.dev` is not one. It turned out not to be necessary: the Worker sees `request.cf`
   *before* the `node:http` bridge flattens the request, so `worker.ts` now exports a `fetch`
   that copies `cf.city`/`cf.region` onto `cf-ipcity`/`cf-region` and dispatches through
   `handleAsNodeRequest`. Verified live: `GET /api/geo` answers
   `{"city":"Jaipur","region":"Rajasthan","country":"IN"}` for a Jaipur visitor — the chip now
   names the city and the form prefills the venue, with no domain and no toggle.
4. **A stat that read like a receipt.** The average-price tile printed `₹1,943.44`; it rounds to
   whole rupees now.

## Owner review round seven — whose event is it

The admin console listed every event but could not say who owned it. `GET
/api/events/mine` now returns `organizerEmail` on each row **for an ADMIN only**
— one `include` on the same query, same pagination — and the console grows an
`Organizer` column (seven headers for an admin, the same six for an organizer,
so a personal list cannot gain the column). The public list and the by-id read
never carry the field, and specs pin all three shapes.

The column cost the table its comfortable widths; the code, name and organizer
cells truncated and the action column clipped. Fixed by a fixed table layout
with explicit widths, rebalanced three times against a screenshot rather than
guessed: codes and addresses now render whole, and the action group wraps rather
than clipping.

## Verification

| Gate | Result |
| --- | --- |
| `npm test -w @gatepass/web` | **258 passed** (25 files) |
| `cd apps/api && npx vitest run` | **375 passed** (29 files) — includes `GET /events/:id`, the malformed-id guard, the bookings' `category`, the event `city` column/filter/derivation, `GET /api/geo`, the visitor-header helper and the admin's widened `mine` |
| `tsc --noEmit` (web + api) | clean |
| `npm run build -w @gatepass/web` | 393.46 kB JS (115.66 kB gzip), 68.23 kB CSS (14.02 kB gzip), `hero.png` 455 kB |
| Deploy | Worker `428bb2f8-d2dd-44b8-be46-30ee25a66201` |
| Browser pass against the deployment (build `2a65c446`; the only later change is the malformed-id 404 guard, which alters no pixels) | `/`, `/?category=concert`, `/?q=zzzz-nothing`, `/events/<id>`, its booking success state, `/bookings` in calendar and list modes, `/organizer`, the edit dialog, `/login`, and at 390px the dashboard, the full-page menu and the event page — **zero page or console errors** |
| Catalogue | six events before and after. Two of the pass's own bookings were cancelled and restored (a live probe: `300 → 299 → 300`). Neon Nights reads `236/240` because the owner made two confirmed bookings from the live site while reviewing — real user activity, left alone. |

Screenshots: `docs/SCREENSHOTS/01…19` — dashboard, filtered, empty, event page, booking success,
My bookings calendar, My bookings list, organizer console, edit dialog, login, mobile dashboard,
mobile menu, mobile event page.

Commits: `196e795` · `407753d` (months) · `3e5eb10` · `d45e84f` (focus trap) · `348cd23` ·
`fdc1658` (rail-era shell, superseded) · `e231e93` · `96233d2` · `7afddf1` · `d3d6f6c` ·
`df7f97e` · `e3e298d` · `9fb3143` · `bed5dff` (prototype rounds) · `73ba5dd` (rail-era docs,
superseded) · `99e0449` · `9a90f6b` · `85ba785` (endpoint) · `48ba00e` · `00d8ef6` · `4860278`
(shell) · `ad8865a` · `f4064f3` · `720a373` (dashboard) · `4f2d721` · `a5a27d4` · `710804e` ·
`760a2cd` (event page) · `a794c50` · `94fa4a9` (calendar) · `ea5ab3c` · `35234c0` · `be77ec1`
(console) · `b9754a6` · `6fbeaf5` · `34129f7` · `7fdcba9` · `7726cb1` (category + clamp) ·
plus the hero, docs and screenshot commits that close the phase.

Superseded commits are called out rather than rewritten: the rail shell and its docs were real
work, committed honestly, and then replaced when the owner changed direction. History is not
squashed to look tidy.

## What the next session should not redo

The direction is settled and shipped: top bar, hero, ticket grid, event page, calendar, full
footer. A new screen inherits `card`/`btn`/`field`/`chip`/`pill`/`perf-line` and the token layer —
it does not get a new palette, a rail, a modal, or a second type family.
