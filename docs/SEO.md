# SEO and link previews

What the deployed app tells search engines and social crawlers, why the two get different
answers, and how to keep the static files honest. The short version: **the site-level head is
static because the crawlers that matter most do not run JavaScript; the per-route head is runtime
because Google and Bing do.**

Related: [`docs/ARCHITECTURE.md`](ARCHITECTURE.md) §13–14 (how the web layers compose),
[`DESIGN.md`](../DESIGN.md) (the palette the OG card reuses), [`AGENTS.md`](../AGENTS.md) (the TDD
and commit rhythm this work follows).

## The deployment shape that forces this design

Gatepass is one Cloudflare Worker serving two things:

- `/api/*` reaches the Express app (`run_worker_first` in [`wrangler.jsonc`](../wrangler.jsonc)).
- Every other path is a Cloudflare Static Asset. [`apps/web/index.html`](../apps/web/index.html)
  is the **only** HTML document; Vite copies it, plus `public/`, into `apps/web/dist` at build
  time. Unknown paths use `not_found_handling: "single-page-application"`, which returns that same
  `index.html`.

So there is no server that can render a route's HTML. The document a crawler receives for
`/events/:id` is byte-for-byte the document it receives for `/`. Two classes of crawler then
diverge:

| Crawler | Runs the SPA? | What it can see |
| --- | --- | --- |
| WhatsApp, Slack, X, Facebook, LinkedIn | **No** | Only the static `<head>` of `index.html` — one title, one description, one image, for every URL. |
| Google, Bing | **Yes** (with a rendering queue) | The static head first, then whatever `document.head` becomes after React mounts and the event query answers. |

That is the whole design constraint. Everything below follows from it; nothing below pretends a
social crawler will execute the router.

## What is static, and why

[`apps/web/index.html`](../apps/web/index.html) owns the site card. These tags are the ones a
non-JS crawler actually reads:

| Tag | Value / decision |
| --- | --- |
| `<title>` | `Gatepass — event tickets, seats held instantly` — the product, never the seeded catalogue: a city in the title is wrong for every reader outside it, and a count is wrong the moment somebody publishes |
| `meta[name=description]` | A real sentence under 160 characters: publish, find, book, cancel; prices in INR; seats held instantly; inventory that never oversells. No city, no count. |
| `link[rel=canonical]` | `https://gatepass.goutamkumar-sharmq.workers.dev/` |
| `meta[property=og:site_name]` | `Gatepass` |
| `meta[property=og:type]` | `website` |
| `meta[property=og:title]`, `og:description` | The same title and description as the document, so the card and the search result agree. |
| `meta[property=og:url]` | The canonical root. |
| `meta[property=og:image]` | Absolute `…/og-image.png`; `og:image:width` 1200, `og:image:height` 630, plus alt text. |
| `meta[name=twitter:card]` | `summary_large_image`, with title, description and image. |
| `meta[name=robots]` | `index, follow, max-image-preview:large`. |
| `meta[name=theme-color]` | `#f7f1e5` (unchanged; the cream canvas). |
| `<html lang="en">` | Declared once, in the same file. |
| Font preloads, favicon, viewport | Kept exactly as they were. |

One static JSON-LD block describes the `WebSite` and its `Organization`: name, url, description,
`inLanguage`, and `sameAs` pointing at the public repository
(`https://github.com/Goutam-11/gatepass`) — the one real profile this project has. It makes no
claim about events, because the catalogue is runtime data; an invented event list here would be
wrong the first time an organizer publishes.

`index.html` is asserted by [`apps/web/tests/staticHead.test.ts`](../apps/web/tests/staticHead.test.ts),
which reads the committed file rather than a rendered page — the rendered page is what non-JS
crawlers do not get. That spec also guards the font preloads, favicon and viewport against a
careless head rewrite.

## What is runtime, and why

Google and Bing execute JavaScript, so the router may replace the route-owned tags while a page is
mounted. Three small modules do it:

| Module | Job |
| --- | --- |
| [`apps/web/src/lib/documentMeta.ts`](../apps/web/src/lib/documentMeta.ts) | Snapshots the static head, writes `title`, description, canonical, `og:title`/`og:description`/`og:url`/`og:type`, `robots` and one JSON-LD block, and restores the snapshot. Starts with `SITE_ORIGIN`, the deployed origin — never `window.location`, so `:5173` cannot leak into a crawlable URL. |
| [`apps/web/src/lib/useDocumentMeta.ts`](../apps/web/src/lib/useDocumentMeta.ts) | Applies the descriptor on mount, re-applies when it actually changes, resets on unmount. Keyed on the serialised descriptor so an inline object literal does not re-run the effect on every keystroke. |
| [`apps/web/src/lib/eventSeo.ts`](../apps/web/src/lib/eventSeo.ts) | Pure builders: event title, event description, and an `Event` graph with `startDate`, `Place`/`PostalAddress`, and `offers` (paise ÷ 100 as a **number**, `priceCurrency: "INR"`, availability closed when sold out or started). `now` is a parameter, so the builders are deterministic and testable. |

`og:image` and `og:site_name` are deliberately **not** per-route. Setting them at runtime would
only help a JS-capable consumer, and the consumers that render them as a card are exactly the ones
that never run the app. Keeping them static is the honest split.

Routes wired today:

| Route | Runtime title | Structured data | Indexing |
| --- | --- | --- | --- |
| `/` | `Find your next night out · Gatepass` | none (a list is not an Event) | indexable; canonical is always `/`, never the filtered query string |
| `/events/:id` | `<event name> in <city> · Gatepass` | `Event` + `Offer` | indexable; neutral `Event · Gatepass` while loading |
| `/login` | `Sign in · Gatepass` | none | indexable |
| `/register` | `Create your account · Gatepass` | none | indexable |
| `/bookings` | `My bookings · Gatepass` | none | `noindex, nofollow` |
| `/organizer` | `Organizer console · Gatepass` | none | `noindex, nofollow` |

The two guarded screens need a session; an anonymous crawler would only be redirected to
`/login`, so indexing them can only produce a login result at a misleading URL. The `noindex` is
route-scoped: the hook restores the static `index, follow` on unmount, so a client-side navigation
back to the catalogue cannot de-index the SPA.

Tests: [`documentMeta.test.ts`](../apps/web/src/lib/documentMeta.test.ts),
[`useDocumentMeta.test.tsx`](../apps/web/src/lib/useDocumentMeta.test.tsx),
[`eventSeo.test.ts`](../apps/web/src/lib/eventSeo.test.ts), plus the route-level specs
[`authMeta`](../apps/web/tests/authMeta.test.tsx),
[`dashboardMeta`](../apps/web/tests/dashboardMeta.test.tsx),
[`eventMeta`](../apps/web/tests/eventMeta.test.tsx) and
[`noindexMeta`](../apps/web/tests/noindexMeta.test.tsx).

## The OG card

[`apps/web/public/og-image.png`](../apps/web/public/og-image.png) is 1200×630 and 272,355 bytes
at the time of writing, under the 400 kB budget. It carries the `gatepass` wordmark, the line
**“Book the seat. Skip the queue.”**, a dek about publishing, finding, booking and cancelling,
the two promises that hold for any catalogue (seats held instantly, inventory that never
oversells), and a stub about a seat rather than an event — one seat, one confirmation, prices in
INR. It names no city, no seeded event and no count, because those expire; the spec pins that
(`apps/web/tests/ogImage.test.ts`). It is legible at 600 px wide: the headline is 63 px at full size, the sub-line
27 px.

It is **not** a screenshot. The source is
[`opendesign/og-card/index.html`](../opendesign/og-card/index.html) — a purpose-built 1200×630
document that copies the `@theme` values from
[`apps/web/src/styles.css`](../apps/web/src/styles.css): cream paper, teal ink, the hot-pink
stamp, the quilt strip, and the product's ticket silhouette (a 14 px `clip-path` notch cut into
each side at the tear line, with depth as a `drop-shadow()` so the shadow follows the cut).

Re-render it from the repository root with the machine's Playwright copy. Playwright is **not** a
repository dependency and must not become one; this command is the whole toolchain:

```bash
# from the repository root
node --input-type=module -e '
import { pathToFileURL } from "node:url";
import { chromium } from "/home/goutamsharma/open-design/node_modules/.pnpm/playwright@1.60.0/node_modules/playwright/index.mjs";

const browser = await chromium.launch({
  executablePath: "/home/goutamsharma/.cache/ms-playwright/chromium-1248/chrome-linux64/chrome",
  args: ["--no-sandbox", "--disable-dev-shm-usage"],
});
const page = await browser.newPage({
  viewport: { width: 1200, height: 630 },
  deviceScaleFactor: 1,
});
await page.goto(pathToFileURL("opendesign/og-card/index.html").href);
await page.evaluate(() => document.fonts.ready);
await page.screenshot({
  path: "apps/web/public/og-image.png",
  clip: { x: 0, y: 0, width: 1200, height: 630 },
});
await browser.close();
'
```

Then confirm the bytes:

```bash
npm test -w @gatepass/web -- tests/ogImage.test.ts
```

That spec checks the PNG signature, the IHDR dimensions (1200×630), the 400 kB ceiling, and that
the generator still contains the copy — an image with no source is an image nobody can update.

## robots.txt and sitemap.xml

Both are real files in [`apps/web/public/`](../apps/web/public), copied into `dist` at build time, so
the Worker serves them instead of the SPA fallback.

[`robots.txt`](../apps/web/public/robots.txt) allows everything public and disallows exactly the
two session routes, then points at the absolute sitemap:

```
User-agent: *
Allow: /
Disallow: /bookings
Disallow: /organizer

Sitemap: https://gatepass.goutamkumar-sharmq.workers.dev/sitemap.xml
```

`Disallow` keeps a crawler out; it is not an access control. Both pages still require a session,
and the API still enforces that.

[`sitemap.xml`](../apps/web/public/sitemap.xml) lists `/`, `/login`, `/register` and the nine event
pages for the seed catalogue. `lastmod` is the **export date** (2026-12-13), not the event's
database `updatedAt` — the static file cannot read Postgres, and inventing a fresher date would be
a lie. `changefreq` is `daily` for the catalogue, `monthly` for the auth pages and `weekly` for an
event; priorities are 1.0, 0.3, 0.4 and 0.8.

### Regenerating the sitemap

The event ids come from the live deployment, not from guesswork:

```bash
curl -s 'https://gatepass.goutamkumar-sharmq.workers.dev/api/events?pageSize=48'
```

`npm run seed:reset` deletes every event and booking, then seeds new rows with **new ids**, so the
sitemap must be regenerated after it. This command writes all twelve entries with today's date as
`lastmod`:

```bash
# from the repository root; then `cd apps/web` happens inside the block
(cd apps/web &&
  curl -s 'https://gatepass.goutamkumar-sharmq.workers.dev/api/events?pageSize=48' \
    | node --input-type=module -e '
        import { writeFileSync } from "node:fs";
        let raw = "";
        for await (const chunk of process.stdin) raw += chunk;
        const { data } = JSON.parse(raw);
        const origin = "https://gatepass.goutamkumar-sharmq.workers.dev";
        const lastmod = new Date().toISOString().slice(0, 10);
        const entries = [
          ["/", "daily", "1.0"],
          ["/login", "monthly", "0.3"],
          ["/register", "monthly", "0.4"],
          ...data.map((event) => [`/events/${event.id}`, "weekly", "0.8"]),
        ];
        const body = entries.map(([path, changefreq, priority]) =>
          `  <url>\n    <loc>${origin + path}</loc>\n    <lastmod>${lastmod}</lastmod>\n    <changefreq>${changefreq}</changefreq>\n    <priority>${priority}</priority>\n  </url>`,
        ).join("\n");
        writeFileSync(
          "public/sitemap.xml",
          `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${body}\n</urlset>\n`,
        );
        console.log(`wrote public/sitemap.xml with ${entries.length} URLs for ${data.length} events`);
      ')
```

Then run the spec that guards the shape:

```bash
npm test -w @gatepass/web -- tests/crawlerAssets.test.ts
```

It expects twelve URLs, nine unique UUID event paths, and no `/bookings` or `/organizer`. If the
seed grows or shrinks, update the spec's count in the same commit — the test is the maintainer's
alarm that a stale sitemap shipped.

## What was deliberately not built

**SSR or prerendering.** An Astro/React Router prerender pass (or an edge HTML template per event)
would let Slack and WhatsApp unfurl a per-event card, and would remove Google's dependency on its
JS rendering queue. It was not built because it changes the deployment shape rather than adding a
tag: a second build target, a second copy of the routing table, a hydration boundary, and a
regeneration step on every event write. The cost of not building it is explicit: **social crawlers
only ever see the site card; per-event `og:*` tags are a Google/Bing affordance, not a universal
one.**

**A dynamic `/sitemap.xml` Worker route.** It could read Postgres on every request and stay current
after any create/update/delete. It was not built because `run_worker_first` is scoped to `/api/*` in
[`wrangler.jsonc`](../wrangler.jsonc) (owned by the deployment configuration, not this pass), a
static sitemap needs no database at the edge, and the catalogue changes only through the organizer
console and `seed:reset` — both of which a maintainer already controls. The cost: after a
`seed:reset` or a large reorganization, the static sitemap is stale until the command above is run
and the site redeployed. `lastmod` being the export date is part of the same trade.

**A per-event `og:image`.** It would need an image pipeline for nine (and future) posters, and a
non-JS crawler would never see the per-route URL anyway. Event posters still appear in the Event
JSON-LD `image`, since that is read by JS-capable consumers.

**Runtime `twitter:*` updates.** X's crawler does not execute the app. The Twitter tags stay
static with the rest of the site card, which is the only value that can reach it.

## The one honest caveat

An event page's `og:title`, `og:description`, `og:type` and canonical are correct **in the DOM**
for a JS-capable consumer, and Google can use them. But a link to
`https://gatepass.goutamkumar-sharmq.workers.dev/events/<id>` pasted into Slack, WhatsApp, X,
Facebook or LinkedIn is fetched by a crawler that does not run JavaScript: it reads
`index.html`, so the unfurl shows the **site-level card**, not the event's name and details.
Nothing in this repository changes that without prerendering; do not claim otherwise in a demo.

You can see the limitation directly:

```bash
curl -s 'https://gatepass.goutamkumar-sharmq.workers.dev/events/<id>' \
  | grep -o '<title>[^<]*</title>'
# <title>Gatepass — event tickets, seats held instantly</title>
```

## Verifying after a deploy

The lead deploys; this pass does not. Once deployed, the static assets can be checked without a
browser:

```bash
BASE=https://gatepass.goutamkumar-sharmq.workers.dev

curl -sI "$BASE/og-image.png" | grep -i 'content-type\|content-length'
curl -s  "$BASE/robots.txt"
curl -s  "$BASE/sitemap.xml" | head -20
```

`/og-image.png` must answer `200` with `image/png` — if it answers HTML, it is the SPA fallback and
the preview is broken. Then, in Google's Rich Results Test or Bing's URL Inspection, check one
event URL for the `Event` graph. Those tools run JavaScript; Slack's debugger does not, which is
the entire point of this document.

## Maintenance checklist

- **Product copy changes** → update the static head in `index.html`, the route descriptors, and the
  OG card copy together, then re-render the PNG and run the web suite.
- **`npm run seed:reset`** → regenerate `sitemap.xml` with the command above, then redeploy.
- **A new public route** → add a `useDocumentMeta` call and a sitemap entry; add a spec that names
  its title and canonical.
- **A new session-only route** → start from `noindex: true` and add it to `robots.txt` if it has a
  stable path.
- **Before pushing** → `npm test -w @gatepass/web`, `npx tsc -p apps/web/tsconfig.json --noEmit`,
  `npm run build -w @gatepass/web`, then confirm `dist/` contains `og-image.png`, `robots.txt` and
  `sitemap.xml`.
