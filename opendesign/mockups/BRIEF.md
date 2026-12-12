# Gatepass — Phase 9 direction prototypes (shared brief)

Read this before building. Every direction prototype follows it; only the
*concept* section differs per file.

## Product

**Gatepass** — event ticket booking, Jaipur, India. Six real events, INR prices,
IST times. Users browse, book a seat count in a modal, then cancel from My
bookings. Organizers manage events in a console. Light theme only this pass.

Purpose of the prototype: let the owner **choose and edit** a visual direction by
clicking around a live dashboard, not by reading a spec.

## Reference DNA (from the owner's brand board)

The footer reference is the brand: a **periwinkle band**, a **cream body**, a
**hot-pink script wordmark**, **deep teal** structure, **orange** accent, and a
repeating **patchwork-quilt strip** used as a divider. Warm, crafted, slightly
retro, but the product surface must read modern and calm.

The dashboard reference contributes: left-navigation energy, a dense but airy
dashboard, a strong primary event ticket card with a QR stub.
The mobile reference contributes: glassy layered cards, soft depth, generous
rounding, ticket-shaped surfaces.
The booking-schedule reference contributes: column lines, a clean calendar,
compact event chips with category tints.

## The shell (same in every direction, only styling differs)

- **≥1024px:** a fixed left rail (~248px) — nav groups at the top, **logo pinned
  bottom-left** with the session/avatar control above it. Content column to the
  right, max ~1180px. A footer band under the page (teal in the brand) carrying
  "Gatepass · Jaipur · all times IST".
- **<1024px:** no rail. Compact top bar (page title left, avatar right) and a
  **floating bottom nav** — a rounded pill, glass/blur, 3–4 icon+label items,
  inset from the safe area, hovering above the content.
- Nav items: `Events`, `My bookings`, `Organizer` (only for an organizer role;
  the USER variant shows `Become an organizer`). Active item is unmistakable.

## Type (self-hosted — do not use Google Fonts CDN links)

```css
@font-face { font-family:"Bricolage Grotesque"; src:url("../../fonts/bricolage-latin.woff2") format("woff2");
  font-weight:200 800; font-display:swap; }
@font-face { font-family:"Bricolage Grotesque"; src:url("../../fonts/bricolage-latin-ext.woff2") format("woff2");
  font-weight:200 800; unicode-range:U+0100-02BA,U+20AD-20C4; font-display:swap; }
@font-face { font-family:"Instrument Sans"; src:url("../../fonts/instrument-latin.woff2") format("woff2");
  font-weight:400 700; font-display:swap; }
@font-face { font-family:"Instrument Sans"; src:url("../../fonts/instrument-latin-ext.woff2") format("woff2");
  font-weight:400 700; unicode-range:U+0100-02BA,U+20AD-20C4; font-display:swap; }
@font-face { font-family:"Kaushan Script"; src:url("../../fonts/kaushan-latin.woff2") format("woff2");
  font-weight:400; font-display:swap; }
```

Roles: **Bricolage Grotesque** = display (event titles, prices, page headings,
numbers — use tabular figures). **Instrument Sans** = UI (body, labels, buttons,
meta). **Kaushan Script** = the `gatepass` wordmark *only*. Never set body copy in
the script. Display tracking: -0.02em to -0.04em at large sizes.

## Palette (baseline tokens — keep the family, you may re-weight for your concept)

| token | hex | use |
| --- | --- | --- |
| `--canvas` | `#F7F1E5` | page cream |
| `--surface` | `#FFFCF6` | cards |
| `--surface-2` | `#F1E8D8` | wells, inputs |
| `--ink` | `#16211F` | primary text |
| `--ink-2` | `#43514C` | secondary text |
| `--muted` | `#6E7C74` | meta |
| `--line` | `#E2D7C4` | hairlines |
| `--teal` | `#1D4744` | structure, footer, active pills |
| `--pink` | `#E9558C` | primary accent |
| `--pink-soft` | `#FBE1EA` | accent wash |
| `--peri` | `#B9C7E8` | supporting brand |
| `--peri-soft` | `#E6EBF8` | supporting wash |
| `--orange` | `#ED7A3F` | secondary accent / warning-ish |
| `--lime` | `#C9D98C` | category / quilt |
| `--success` | `#2C7A5B` | |
| `--danger` | `#B3261E` | |

Category tints: concert → pink, conference → periwinkle, sports → teal, theatre →
orange, other → lime. Event artwork is **CSS art** (layered gradients, grain,
geometric shapes) — no stock photos, no external image URLs, no network assets.
Put a tiny monospace label on the artwork only if it reads as intentional.

## Content (real copy — do not invent events)

| name | category | venue | date (IST) | price | seats |
| --- | --- | --- | --- | --- | --- |
| Neon Nights: Synthwave Live | concert | Jawahar Kala Kendra, Jaipur | 14 Feb 2027 · 7:00 PM | ₹1,499 | 240 |
| Founders Table 2027 | conference | Jaipur Convention Centre, Sitapura | 2 Mar 2027 · 10:00 AM | ₹4,999 | **sold out** |
| Rajasthan Derby | sports | Sawai Mansingh Stadium, Jaipur | 14 Mar 2027 · 4:00 PM | ₹899 | 500 |
| Rangoli: A Kathak Evening | theatre | Albert Hall Museum, Jaipur | 27 Mar 2027 · 7:30 PM | ₹749 | 180 |
| Pink City Lit Fest | conference | Hotel Clarks Amer, Jaipur | 10 Apr 2027 · 11:00 AM | ₹2,499 | 300 |
| Jaipur Food Carnival | other | Narain Niwas Palace, Jaipur | 24 Apr 2027 · 6:00 PM | ₹599 | 400 |

Pinned strings (the app's tests assert them — use them verbatim): `Book tickets`,
`Sold out`, `Booking closed`, `Showing 1–6 of 6 events`, `Page size`, `Search
events, venues…`, `No events match those filters.`, `Clear filters`,
`Confirm booking`, `View bookings`, `You don't manage this event.`

## Frames to render (all in one self-contained `index.html`)

1. **Desktop dashboard** at 1280px wide: rail + header + search/filters + event
   grid + pagination row. Include the sold-out card and one "closed" state.
2. **Mobile** at 390px: same dashboard with the floating bottom nav, one column,
   and a visible booking action.
3. **Booking modal** over the dashboard (one state: 2 tickets, ₹1,499 each, total
   ₹2,998, `Confirm booking`).
4. **Ticket / row** sample: one My-bookings row (event, code chip, 2 tickets,
   ₹2,998, status pill, Cancel) and one organizer table row.

Render them as side-by-side framed canvases on a neutral backdrop, each labelled,
so the owner can compare. Mobile frame must be a real 390px-wide container with a
phone-ish radius, not a scaled screenshot.

## Controls (this is what "view and edit" means)

A small fixed control bar (bottom-right, or a top strip in the frame) with:

- **Accent**: pink / periwinkle / orange — swaps `--accent` family.
- **Density**: comfortable / compact — swaps a spacing multiplier.
- **Radius**: soft (16-20px) / sharp (4px).
- **Nav**: rail / floating — for the desktop frame.
- Optional: a **motion** toggle.

Implement with CSS custom properties on `:root[data-accent]` etc., persisted to
`localStorage` is not needed. Controls must actually change the render.

## Craft rules

- No emoji. Icons: inline SVG from a consistent 1.5px stroke set (draw only
  primitives — circle, square, line, simple ticket outline). No icon fonts.
- Touch targets ≥44px. Visible focus rings on every interactive element.
- Motion: expressive but purposeful — hover lift, image scale, dialog fade+scale,
  one ticket-peel success moment. Everything wrapped in
  `@media (prefers-reduced-motion: reduce)`.
- Contrast: body text ≥4.5:1 on cream; the pink accent is a *fill* (dark ink on
  pink), not body text on cream.
- Close every tag, quote every attribute, no build step, no external requests.
- Keep files under ~1000 lines; split if longer.

## Deliverable

`opendesign/mockups/<direction>/index.html` — self-contained. Announce the file
path when done, plus one line on the concept and anything you deliberately
skipped.
