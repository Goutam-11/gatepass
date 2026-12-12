# DESIGN.md — Gatepass

The visual contract for the product surface. Tokens here are implemented once, in
[`apps/web/src/styles.css`](apps/web/src/styles.css); components consume them and never
invent a colour, radius or duration. Decisions that shaped this file are in
[`docs/PLAN.md`](docs/PLAN.md) (D22) and [`decisions/phase-9-design.md`](decisions/phase-9-design.md).

**Direction — “Box office.”** A beautifully printed ticket: warm cream paper, deep teal
ink, one hot-pink stamp, dates punched into the artwork, cards cut along a perforation.
Modern and calm in structure, crafted in detail. Light theme only (D22); the token layer
is structured so a dark palette can be added without touching a component.

The prototype this ports is [`opendesign/mockups/box-office/`](opendesign/mockups/box-office/)
(`index.html` + `style.css`). When a number is in doubt, that file is the answer.

## Where the look comes from

| Source | What was taken |
| --- | --- |
| Owner's brand board (Homecourt footer) | cream body, periwinkle band, hot-pink script wordmark, deep-teal footer, patchwork-quilt strip, orange accent |
| YowTix dashboard reference | dense event cards, category tints, strong primary card — its left navigation was replaced by the prototype's top bar |
| Justice Tour mobile cards | date badge stamped on artwork, ticket-shaped surfaces, soft depth |
| Booking-schedule reference | column rules, compact event chips, calendrical rhythm |
| Existing Gatepass UI | every string, state and DTO field (unchanged) |

## Colour

Raw ramps live in `opendesign/design-systems/gatepass/tokens/colors_and_type.css`; the app
uses only the semantic tokens below. Neutrals stay inside a warm cream family — there is
no pure white and no pure black anywhere in the product.

| Token | Hex | Role |
| --- | --- | --- |
| `canvas` | `#f7f1e5` | page background, the “paper” |
| `canvas-2` | `#fbf7ee` | the lighter paper edge (quilt/artwork) |
| `surface` | `#fffcf6` | cards, dialogs, inputs, the pills in the top bar |
| `surface-2` | `#f1e8d8` | recessed wells, table headers, disabled fills |
| `ink` | `#16211f` | primary text, primary button fill, active nav pill |
| `ink-2` | `#43514c` | secondary text, quiet labels |
| `muted` | `#6e7c74` | meta, captions, placeholders |
| `line` | `#e2d7c4` | hairlines, card borders, dashed perforations |
| `line-strong` | `#cfc0a6` | hover borders, blocked-action outlines, ticket notches |
| `accent` | `#d63b78` | the stamp: wordmark, focus moments, active markers, links |
| `accent-strong` | `#b52f64` | accent hover/pressed |
| `accent-soft` | `#fbe1ea` | accent wash, selection, quiet badges, the selected calendar chip |
| `pink` | `#e9558c` | decorative pink in the quilt, footer wordmark and artwork |
| `teal` | `#1d4744` | structure: the footer block, button hover, auth panel |
| `teal-deep` | `#14312f` | the footer's bottom band |
| `on-teal` | `#f9f4e8` | headings and links on teal |
| `on-teal-soft` / `on-teal-dim` | 86% / 66% cream | body and secondary text on teal |
| `on-teal-faint` / `on-teal-line` | 45% / 24% cream | legal row, footer titles, rules on teal |
| `cal-out` | `#f4edde` | calendar days outside the month |
| `cal-chip` | `#f1e8d8` | the calendar's neutral booking chip |
| `cal-concert` / `cal-conference` / `cal-sports` / `cal-theatre` | `#e9558c` / `#8fa3d6` / `#1d4744` / `#ed7a3f` | the four category rules (`other` uses `lime`) |
| `peri` / `peri-soft` | `#b9c7e8` / `#e6ebf8` | supporting brand, conference category |
| `orange` / `orange-soft` | `#ed7a3f` / `#fdf0e6` | theatre category, warnings |
| `lime` / `lime-soft` | `#c9d98c` / `#f0f4de` | sports/other category, quilt |
| `success` / `success-soft` | `#2c7a5b` / `#e6f2ec` | confirmed bookings, in-stock, the live dot in the status chip |
| `danger` / `danger-soft` | `#b3261e` / `#fbeeed` | sold out, destructive actions, errors, cancelled chips |
| `warning` / `warning-soft` | `#a85812` / `#fdf0e6` | closed / attention states |

**Accent rules.** The accent is a *fill or a mark*, never small text on cream. Body text is
`ink`; secondary is `ink-2`; anything at 12px or smaller is `muted`. On an accent fill the
text is `ink`, never white — pink-on-white and white-on-pink both fail AA at small sizes.
Category tints are a legend, not a decoration: they appear as a 7px dot in a filter chip,
the left rule of a calendar chip, a thumbnail wash, and the D30 placeholder artwork —
nowhere else.

## Typography

Three self-hosted faces (OFL, committed to `apps/web/public/fonts/`), no runtime CDN.

| Face | Files | Use |
| --- | --- | --- |
| **Bricolage Grotesque** (variable, `opsz` 12–96, 200–800) | `bricolage-latin*.woff2` | hero and page titles, card titles, prices, totals, the date stamp |
| **Instrument Sans** (variable, 400–700) | `instrument-latin*.woff2` | body, labels, buttons, meta, form fields, the footer |
| **Kaushan Script** (400) | `kaushan-latin.woff2` | the `gatepass` wordmark and the one script word in a headline **only** |

Scale (rem, 16px root):

| Role | Size | Weight | Tracking / leading |
| --- | --- | --- | --- |
| Hero `hero-title` | clamp 2.375 → 3.625rem (2.125rem on phones) | 500 | -0.042em / 0.98, balanced |
| Page title `page-title` | clamp 2 → 2.375rem | 500 | -0.038em / 1.02 |
| Section `display-lg` | 1.875rem | 500 | -0.034em / 1.06 |
| Card title `card-title` | 1.1875rem | 600 | -0.022em / 1.16, balanced |
| Ticket title | 1.1875rem | 600 | -0.022em / 1.16 |
| Price | 1.0625rem | 600 | -0.02em, tabular |
| Dialog title | 1.4375rem | 600 | -0.028em |
| Body | 0.875rem | 400 | 1.55 |
| Dense meta | 0.78125rem | 400 | 1.45 |
| Label | 0.8125rem | 500 | — |
| Eyebrow | 0.65625rem | 600 | 0.15em, uppercase |
| Caption | 0.71875rem | 400 | 1.45 |

All dates, prices, seat counts, page counts and totals use `font-variant-numeric:
tabular-nums` so columns line up. Months are always three letters (`Sep`, never `Sept`).
The script face is a spice: one word per headline, the wordmark, the hero artwork note.

## Space, shape, depth

- Spacing scale: 4, 8, 12, 16, 20, 24, 32, 40, 48px. Card padding 16px; page gutters 16px
  (mobile) → 24px (≥640) → 40px (≥1024).
- One content column: `--page-max` 1180px. The top bar, the page and the footer share the
  same gutters, so the status chip, a card and the footer's first column all line up.
- Radii: `card` 18px, `panel` 14px, controls/inputs 10px, chips and pills fully round.
  Nothing above 18px except the topped pills and the event-page photograph (22px).
- Elevation: `shadow-card` is a 1px hairline shadow only. Hover adds `shadow-lift`
  (`0 20px 44px -28px` ink at 55%). Dialogs use `shadow-dialog`. No inner shadows, no
  coloured glows. **Ticket cards use `filter: drop-shadow()`, never `box-shadow`** — the
  shadow has to follow the clip-path silhouette.
- The **perforation** (`.perf`) is the signature: a 1.5px dashed line with two 16px
  canvas-coloured circles punched into the card edges. It separates a card's body from
  its stub and appears nowhere a tear would be meaningless.
- **The ticket cut** (`.ticket`) is the same idea as a silhouette: `--notch: 12px` and
  `--tear: 74px` describe two notch wedges cut into the sides at the tear line via
  `clip-path: polygon(…)`. `border-radius` stays on the painted background, so the corners
  are still round inside the clip. The dashed tear (`.perf-line`) sits exactly at
  `--tear` from the bottom; the stub below it holds price, scarcity and the one action.

## Layout

- **≥1024px — the top bar.** Sticky, cream, with a gradient that dissolves the last 38%
  into the page. Three columns on one 1180px row: the status chip
  (`Jaipur · all times IST` with a live dot) on the left, the centred nav pill (ticket mark,
  script wordmark, divider, `Events / My bookings / Organizer`) in the middle, and the
  session on the right. The nav pill is 54px tall, `surface`, fully round, with the active
  destination filled `ink` and cream (`aria-current="page"`, set by `NavLink`). Signed out,
  the right slot is `Sign in` + `Create account`; signed in it is the 44px account chip.
- **<1024px — the phone bar.** Wordmark on the left, a 44px `Menu` button on the right.
  No bottom tab bar, no rail, no drawer. The menu is full-page: cover the viewport, lock
  body scroll, trap focus, close on Escape and on `Close menu`, and hand focus back to the
  `Menu` button. Numbered 30px links, the session block, the socials and the place/currency
  note, with the session pinned to the bottom.
- **Pages** use `.page` (26px top) and `.page-head` (eyebrow + `page-title` + tools). The
  event page is a two-column grid: the event content on the left (55%), a sticky right rail
  (`.event-side`) holding the 340px-ish booking panel above the cancellation/share cards,
  until 1180px, where it becomes one column.
- **Hero** — the dashboard's opening: a 1.02fr / 0.98fr grid, copy left (eyebrow, display
  headline with the season pass in script, one sentence of dek, two actions, three season
  stats over a hairline) and the season artwork right, floating on a soft radial wash with
  a drop shadow and a script note. Collapses to one column at 1180px.
- **Footer** — on every shell page: the 16px quilt strip, the teal block (brand + blurb +
  address + socials, three link columns, the decorative newsletter), the legal row with
  payment marks, and the darker bottom band (`Made in Jaipur` / currency / timezone). Only
  routes that exist are links; everything else is a non-link span or `mailto:`.
- The dashboard grid is 1-up to 720px, 2-up to 1180px, 3-up above.

## Components

| Component | Rules |
| --- | --- |
| **Top bar** | See Layout. The status chip is 34px with a `success` dot; the nav pill 54px; the account chip 44px. The session menu opens below the trigger, right-aligned. |
| **Ticket card** | The clip-path silhouette above. Artwork 16:9 with a cream date stamp (`14` + `FEB`) top-right and a category tag bottom-left, or the D30 category artwork; title, venue, time; dashed tear; stub with price, `N of M seats left` and one action. Hover lifts 4px, deepens the drop shadow and scales the artwork 1.04×. Sold out does not lift and wears the tilted `Sold out` stamp. |
| **Hero** | `.hero`, `.hero-grid`, `.hero-copy`, `.hero-title` (script `<em>`), `.hero-dek`, `.hero-actions`, `.hero-stats`, `.hero-art`. |
| **Calendar** | Month grid inside `.cal`: 7 columns, 92px cells, `cal-out` days beyond the month, today's date as an ink circle. One `.cal-chip` per booking with a 3px category rule (confirmed) or a dashed, struck-through chip (cancelled). Legend + `Showing x–y of n` in the footer row; month switcher and Calendar/List toggle in the page head. |
| **Event page** | Photograph with the date stamp and a category/venue caption; eyebrow with the event code; display title; `event-meta` row with icons; prose; two `info-card`s; venue block with the map placeholder and pin; organiser card; the booking panel (price, stepper, `2 × price`, fee, total, Confirm, fine print, trust row); cancellation and share cards; a `mini-grid` of more this season. |
| **Primary button** | `ink` fill, cream text, 38px tall (46px when full-width). |
| **Ghost button** | transparent, `line` border, `ink-2` text. |
| **Blocked action** | striped `surface-2` fill, **dashed** `line-strong` border, lock icon, the reason as the label (`Sold out`, `Booking closed`), `cursor: not-allowed`. Never a grey ghost. |
| **Danger action** | `danger-soft` fill, `danger` text, used only for Delete/Cancel. |
| **Chip** | 34px, pill, `line` border; active = `ink` fill + cream text (`aria-pressed` drives it). A `.chip-select` is dashed and opens something. |
| **Field** | `surface` fill, `line` border, 3px teal ring on focus, red ring plus `aria-invalid` on error, error text linked by `aria-describedby`. Search fields add an icon and a `⌘K` hint. |
| **Status pill** | 10px uppercase, `success` / `muted` / `danger` wash with a leading dot drawn by `::before`. |
| **Dialog** | `ink/55` scrim with 2px blur, cream panel, 22px radius, 24px padding, title in display type, close control as a quiet icon button. Focus is trapped and returned; Escape dismisses unless a write is in flight. |
| **Mobile menu** | Full page, cream, `menu-in` 220ms. Head (wordmark + `Close menu` with an X), numbered links, and a foot with the session, socials and the note. Session block: avatar, name, email, `Sign out`; signed out, `Sign in` + `Create account`. |
| **Table** | `table-card` wrapper with an `overflow-x-auto` scroll container, `surface-2` header in eyebrow styling, hairline row rules, code cell in muted tabular, actions as `btn-xs`. |
| **Skeleton** | `surface-2` blocks with a 1.5s left-to-right cream sweep. Six card skeletons on the dashboard, never a spinner. |
| **Empty / error** | Centred `card` with one display line, one sentence, one action. Empty uses the quilt strip at 60% as a quiet motif; error uses a `danger-soft` icon chip. |
| **Auth** | Two panes from 1024px: a teal brand panel with the quilt motif at 25%, the wordmark and the season line on the left; a quiet cream form column on the right. Below 1024px the panel folds away to the wordmark and a way back. |
| **404** | The same ticket silhouette, cut at a 52px tear, with `404` as a teal watermark, one sentence and one action, then the quilt strip and the bottom band. |

## Motion

Expressive, but every animation must survive `prefers-reduced-motion` (the base layer
collapses all durations to 1ms).

| Moment | Behaviour |
| --- | --- |
| Ticket hover | lift 4px + artwork 1.04×, 380ms `--ease-soft`; the drop shadow follows the cut |
| Grid entrance | `rise-in` 380ms, 8px rise, staggered 30ms per card up to six |
| Dialog open | `dialog-in` 220ms spring: fade + 10px rise + 0.986 scale |
| Mobile menu open | `menu-in` 220ms: fade and an 8px drop |
| Chip / button / row hover | colour or 1px lift, 150–220ms |
| Booking success | `ticket-peel` 520ms: the stub is clipped and peeled once, then settles |
| Skeleton | 1.5s linear sweep |
| Focus | 2px `ink` outline, 2px offset, always visible; cream on teal |

## Accessibility commitments

- Every interactive element is keyboard reachable with a visible focus ring; dialogs and
  the mobile menu trap focus, return it to the opener, and are dismissible with Escape.
- Touch targets ≥44px on mobile: the `Menu` button, the account chip, the session's
  `Sign out`, and the menu's link rows are 44–68px. The stepper keeps the prototype's 40px
  squares inside a padded control.
- `aria-expanded` and `aria-controls` on the `Menu` button, `aria-current="page"` on the
  active destination in both the pill and the mobile menu, `aria-modal` + a name on the
  menu panel.
- Errors are `role="alert"`, successes are `role="status"`, in-flight work is never silent.
- Contrast: body text ≥4.5:1 on cream; the smallest meta text uses `muted` (`#6e7c74`),
  which clears 4.5:1 on `canvas`; accent text is limited to ≥14px semibold link labels.
  On teal the four-step cream ramp keeps the legal row and footer titles above 4.5:1
  where they are text, and purely decorative at 24–45%.
- A blocked booking is announced, not just greyed: the button keeps its label and
  `disabled`, and the scarcity line states why.

## Out of scope for this pass

Dark mode, a second locale or currency, stock photography, decorative illustration
beyond the quilt strip and the category artwork, and any change to API contracts,
business rules or the six seeded events.
