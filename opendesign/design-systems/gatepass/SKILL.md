---
name: gatepass-design
description: The Gatepass design system — cream paper, teal ink, hot-pink stamp, perforated ticket motifs, Bricolage Grotesque + Instrument Sans + a Kaushan Script wordmark. Use for any Gatepass UI, screen, deck or marketing surface.
---

# Gatepass design system

**Product:** event ticket booking, Jaipur, India. INR, IST, light theme only.
**Feeling:** a beautifully printed box-office ticket — warm paper, confident ink,
one hot-pink stamp, nothing shouty.

Read `tokens/colors_and_type.css` before writing any CSS. It is the single source
of colour, type, space, radius, shadow and motion values.

## The five rules

1. **Cream is the room, teal is the structure, pink is the stamp.** Pink never
   fills a large area and never sits under small text; it marks a moment (the
   wordmark, a date badge, a focus ring, an active stamp).
2. **Display type is Bricolage Grotesque at 500–600, tracking -0.02 to -0.04em.**
   Prices and dates use tabular figures. Body and labels are Instrument Sans.
   The Kaushan Script face is *only* the `gatepass` wordmark.
3. **Cards are tickets.** Artwork on top, a dashed perforation with two notch
   holes, then a stub carrying price, scarcity and one action.
4. **One action per surface.** A primary button is ink on cream; secondary is a
   hairline outline; a blocked action is unmistakable (dashed border, striped
   fill, lock icon, the reason spelled out — never a grey ghost).
5. **Motion is expressive but legible.** Hover lifts 3px and zooms artwork 1.03×,
   dialogs fade + 10px, one ticket-peel on booking success. Every animation is
   inside a `prefers-reduced-motion` guard.

## Surfaces

| surface | token | note |
| --- | --- | --- |
| page | `--surface-canvas` | warm cream, never white |
| card / panel | `--surface-primary` | off-white cream |
| well / input | `--surface-secondary` | one step darker |
| rail / footer | `--surface-inverse` or cream gradient | teal for the footer band |
| dialog | `--surface-primary` over `--surface-scrim` | 20px radius |

## Layout

Desktop ≥1024px: fixed 248px left rail — nav groups at the top, **wordmark pinned
bottom-left** with the session control above it, quilt-stripe hairline on the rail
edge. Content column max 1180px. Teal footer band with a quilt strip.

Mobile <1024px: no rail. Compact top bar, content with 16px gutters and 120px
bottom padding, and a **floating bottom nav** — a blurred cream pill, 44px+ hit
targets, active item filled ink.

## Do not

- Do not use a blue-purple gradient, a shadowless white card, or emoji icons.
- Do not set body copy in the script face.
- Do not use pure white or pure black.
- Do not add a second accent to a single component.
