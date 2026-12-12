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
3. **Cards are tickets, cut with `clip-path`.** Artwork on top, then one card
   body; a dashed perforation crosses the card at the tear line and two notch
   wedges are cut out of the silhouette. The stub carries price, scarcity and
   one action. Never stack three boxes with borders between them.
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

Desktop ≥1024px: **top navigation**, not a rail — a sticky bar with a status chip,
a centred pill holding the wordmark and the links, and the session chip on the
right. Content column max 1180px, opening with a hero (display headline, one
sentence of dek, two actions, three season stats, and the season artwork on the
right).

Mobile <1024px: a compact bar with the wordmark and a **Menu** button. The menu
is a **full-page overlay** — numbered display-size links, the session block and
the socials — not a drawer and not a bottom tab bar.

Every page ends in the **full footer**: quilt strip, then a teal block with the
brand column (blurb, address, socials), three link columns, a newsletter form,
a legal row with payment chips, and a darker bottom band with the place, the
currency and the timezone.

## Do not

- Do not use a blue-purple gradient, a shadowless white card, or emoji icons.
- Do not put the wordmark in a rail, and do not ship a footer that is one line.
- Do not set body copy in the script face.
- Do not use pure white or pure black.
- Do not add a second accent to a single component.
