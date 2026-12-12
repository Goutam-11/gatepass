# DESIGN.md — Gatepass

The visual contract for the product surface. Tokens here are implemented once, in
[`apps/web/src/styles.css`](apps/web/src/styles.css); components consume them and never
invent a colour, radius or duration. Decisions that shaped this file are in
[`docs/PLAN.md`](docs/PLAN.md) (D22) and [`decisions/phase-9-design.md`](decisions/phase-9-design.md).

**Direction — “Box office.”** A beautifully printed ticket: warm cream paper, deep teal
ink, one hot-pink stamp, dates punched into the artwork, cards cut along a perforation.
Modern and calm in structure, crafted in detail. Light theme only (D22); the token layer
is structured so a dark palette can be added without touching a component.

## Where the look comes from

| Source | What was taken |
| --- | --- |
| Owner's brand board (Homecourt footer) | cream body, periwinkle band, hot-pink script wordmark, deep-teal footer, patchwork-quilt strip, orange accent |
| YowTix dashboard reference | left-navigation product shell, dense event cards, category tints, strong primary card |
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
| `surface` | `#fffcf6` | cards, dialogs, inputs |
| `surface-2` | `#f1e8d8` | recessed wells, table headers, disabled fills |
| `ink` | `#16211f` | primary text, primary button fill |
| `ink-2` | `#43514c` | secondary text, quiet labels |
| `muted` | `#6e7c74` | meta, captions, placeholders |
| `line` | `#e2d7c4` | hairlines, card borders, dashed perforations |
| `line-strong` | `#cfc0a6` | hover borders, blocked-action outlines |
| `accent` | `#d63b78` | the stamp: wordmark, focus moments, active markers, links |
| `accent-strong` | `#b52f64` | accent hover/pressed |
| `accent-soft` | `#fbe1ea` | accent wash, selection, quiet badges |
| `pink` | `#e9558c` | decorative pink in quilt + artwork |
| `teal` | `#1d4744` | structure: active rail item, footer band, button hover |
| `peri` / `peri-soft` | `#b9c7e8` / `#e6ebf8` | supporting brand, conference category |
| `orange` / `orange-soft` | `#ed7a3f` / `#fdf0e6` | theatre category, warnings |
| `lime` / `lime-soft` | `#c9d98c` / `#f0f4de` | sports category, quilt |
| `success` / `success-soft` | `#2c7a5b` / `#e6f2ec` | confirmed bookings, in-stock |
| `danger` / `danger-soft` | `#b3261e` / `#fbeeed` | sold out, destructive actions, errors |
| `warning` / `warning-soft` | `#a85812` / `#fdf0e6` | closed / attention states |

**Accent rules.** The accent is a *fill or a mark*, never small text on cream. Body text is
`ink`; secondary is `ink-2`; anything at 12px or smaller is `muted`. On an accent fill the
text is `ink`, never white — pink-on-white and white-on-pink both fail AA at small sizes.
Category tints are a legend, not a decoration: they appear as a 7px dot in a filter chip,
a thumbnail wash, and the D30 placeholder artwork — nowhere else.

## Typography

Three self-hosted faces (OFL, committed to `apps/web/public/fonts/`), no runtime CDN.

| Face | Files | Use |
| --- | --- | --- |
| **Bricolage Grotesque** (variable, `opsz` 12–96, 200–800) | `bricolage-latin*.woff2` | page titles, card titles, prices, totals, the date stamp |
| **Instrument Sans** (variable, 400–700) | `instrument-latin*.woff2` | body, labels, buttons, meta, form fields |
| **Kaushan Script** (400) | `kaushan-latin.woff2` | the `gatepass` wordmark **only** |

Scale (rem, 16px root):

| Role | Size | Weight | Tracking / leading |
| --- | --- | --- | --- |
| Page title `display-xl` | clamp 1.75 → 2.75rem | 500 | -0.038em / 1.02 |
| Section `display-lg` | 1.875rem | 500 | -0.034em / 1.06 |
| Card title `card-title` | 1.1875rem | 600 | -0.022em / 1.16, balanced |
| Price | 1.0625rem | 600 | -0.02em, tabular |
| Dialog title | 1.4375rem | 600 | -0.028em |
| Body | 0.875rem | 400 | 1.55 |
| Dense meta | 0.78125rem | 400 | 1.45 |
| Label | 0.8125rem | 500 | — |
| Eyebrow | 0.65625rem | 600 | 0.15em, uppercase |
| Caption | 0.71875rem | 400 | 1.45 |

All dates, prices, seat counts, page counts and totals use `font-variant-numeric:
tabular-nums` so columns line up. Months are always three letters (`Sep`, never `Sept`).

## Space, shape, depth

- Spacing scale: 4, 8, 12, 16, 20, 24, 32, 40, 48px. Card padding 16px; page gutters 16px
  (mobile) → 40px (≥1024).
- Radii: `card` 18px, `panel` 14px, controls/inputs 10px, chips and pills fully round.
  Nothing above 18px except the pill nav.
- Elevation: `shadow-card` is a 1px hairline shadow only. Hover adds `shadow-lift`
  (`0 20px 44px -28px` ink at 55%). Dialogs use `shadow-dialog`. No inner shadows, no
  coloured glows.
- The **perforation** (`.perf`) is the signature: a 1.5px dashed line with two 16px
  canvas-coloured circles punched into the card edges. It separates a card's body from
  its stub and appears nowhere a tear would be meaningless.

## Layout

- **≥1024px** — fixed 248px rail: `Jaipur · IST` eyebrow, a `Discover` group (Events, My
  bookings), a `Manage` group (Organizer, with an `ORG` badge for an organizer), then the
  session menu and the wordmark pinned to the **bottom left**. A 6px quilt stripe runs down
  the rail's inner edge at 55% opacity. Content column max 1180px, 40px gutters.
- **<1024px** — no rail. A 56px sticky top bar (wordmark, session avatar) and a **floating
  bottom nav**: a blurred cream pill inset `max(1rem, safe-area)` from the bottom, 52px
  items, the active item filled `ink`. Content clears it with 112px of bottom padding.
- Footer on every screen: quilt strip, then a teal band — wordmark, `Gatepass · Jaipur ·
  all times IST`, and an `₹ INR` note.
- The dashboard grid is 1-up to 640px, 2-up to 1280px, 3-up above.

## Components

| Component | Rules |
| --- | --- |
| **Event card** | Artwork 16:9 with a cream date stamp (`14` + `FEB`) top-right and a category tag bottom-left; title, venue, time; `perf`; stub with price, `N of M seats left`, one action. Hover lifts 3px and scales the artwork 1.035×. |
| **Primary button** | `ink` fill, cream text, 38px tall (46px when full-width in a dialog). |
| **Ghost button** | transparent, `line` border, `ink-2` text. |
| **Blocked action** | striped `surface-2` fill, **dashed** `line-strong` border, lock icon, the reason as the label (`Sold out`, `Booking closed`), `cursor: not-allowed`. Never a grey ghost. |
| **Danger action** | `danger-soft` fill, `danger` text, used only for Delete/Cancel. |
| **Chip** | 34px, pill, `line` border; active = `ink` fill + cream text (`aria-pressed` drives it). |
| **Field** | `surface` fill, `line` border, 3px teal ring on focus, red ring plus `aria-invalid` on error, error text linked by `aria-describedby`. |
| **Status pill** | 10px uppercase, `success` / `muted` / `danger` wash with a leading dot. |
| **Dialog** | `ink/55` scrim with 2px blur, cream panel, 22px radius, 24px padding, title in display type, close control as a quiet icon button. Focus is trapped and returned; Escape dismisses unless a write is in flight. |
| **Table** | `panel` wrapper, scroll container, `surface-2` header in eyebrow styling, hairline row rules, code cell in muted tabular, actions as `btn-xs`. |
| **Skeleton** | `surface-2` blocks with a 1.5s left-to-right cream sweep. Six card skeletons on the dashboard, never a spinner. |
| **Empty / error** | Centred `card` with one display line, one sentence, one action. Empty uses the quilt strip at 60% as a quiet motif; error uses a `danger-soft` icon chip. |

## Motion

Expressive, but every animation must survive `prefers-reduced-motion` (the base layer
collapses all durations to 1ms).

| Moment | Behaviour |
| --- | --- |
| Card hover | lift 3px + artwork 1.035×, 300–500ms `--ease-soft` |
| Grid entrance | `rise-in` 380ms, 8px rise, staggered 30ms per card up to six |
| Dialog open | `dialog-in` 220ms spring: fade + 10px rise + 0.986 scale |
| Chip / button / row hover | colour or 1px lift, 150–220ms |
| Booking success | `ticket-peel` 520ms: the stub is clipped and peeled once, then settles |
| Skeleton | 1.5s linear sweep |
| Focus | 2px `ink` outline, 2px offset, always visible |

## Accessibility commitments

- Every interactive element is keyboard reachable with a visible focus ring; dialogs trap
  focus, return it to the opener, and are dismissible with Escape.
- Touch targets ≥44px on mobile (floating nav items are 52px).
- Errors are `role="alert"`, successes are `role="status"`, in-flight work is never silent.
- Contrast: body text ≥4.5:1 on cream; the smallest meta text uses `muted` (`#6e7c74`),
  which clears 4.5:1 on `canvas`; accent text is limited to ≥14px semibold link labels.
- A blocked booking is announced, not just greyed: the button keeps its label and
  `disabled`, and the scarcity line states why.

## Out of scope for this pass

Dark mode, a second locale or currency, stock photography, decorative illustration
beyond the quilt strip and the category artwork, and any change to API contracts,
business rules or the six seeded events.
