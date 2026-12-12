# Gatepass design system — index

Direction: **Box office** (chosen in Phase 9; see `decisions/phase-9-design.md`).

## Sources consulted

- Owner's brand board — the Homecourt footer (cream body, periwinkle band,
  hot-pink script wordmark, deep-teal footer, patchwork-quilt strip, orange hand).
- YowTix dashboard reference — left-navigation product shell, dense event cards,
  QR pass, category tints.
- Justice Tour mobile cards — glassy layered surfaces, date badge on artwork,
  ticket-shaped card with a price pill.
- Booking-schedule reference — column rules, calendar rail, compact chips.
- The existing Gatepass web app (`apps/web/src`) — copy, states, DTO fields.

## Index

- `tokens/colors_and_type.css` — raw ramps + semantic tokens + type roles.
- `assets/logos/gatepass-mark.svg` — the ticket mark (strokes currentColor; the
  wordmark is live text in Kaushan Script, never an image).
- `SKILL.md` — the portable rules.

## Type faces

Self-hosted in `apps/web/public/fonts/` (OFL, committed):

- **Bricolage Grotesque** — display, `opsz` 12–96, weight 200–800.
- **Instrument Sans** — UI, weight 400–700.
- **Kaushan Script** — the wordmark only, weight 400.

## Confident / unsure

Confident: the palette roles, the clip-path ticket card, the top-bar shell with a
full-page mobile menu, the type pairing, the quilt strip as a structural divider.

Unsure: whether the pink should lighten at large type sizes on cream (it passes
AA at 19px+ but not at 12px), and whether the patchwork strip belongs on every
page or only the dashboard and footer. Both are flagged in the phase record.
