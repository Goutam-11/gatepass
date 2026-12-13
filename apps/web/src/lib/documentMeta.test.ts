import { beforeEach, describe, expect, it } from "vitest";
import {
  SITE_ORIGIN,
  absoluteUrl,
  applyDocumentMeta,
  resetDocumentMeta,
  type RouteMeta,
} from "./documentMeta";

/**
 * jsdom starts with an empty head, so every spec first installs the static tags
 * that `apps/web/index.html` ships. The module snapshots those once and treats
 * them as the baseline to restore — which is exactly what the deployed page
 * has before a route paints anything.
 */
const STATIC_HEAD = `
  <title>Gatepass — static title</title>
  <meta name="description" content="Static description." />
  <link rel="canonical" href="https://gatepass.goutamkumar-sharmq.workers.dev/" />
  <meta property="og:site_name" content="Gatepass" />
  <meta property="og:type" content="website" />
  <meta property="og:title" content="Gatepass — static title" />
  <meta property="og:description" content="Static description." />
  <meta property="og:url" content="https://gatepass.goutamkumar-sharmq.workers.dev/" />
  <meta property="og:image" content="https://gatepass.goutamkumar-sharmq.workers.dev/og-image.png" />
  <meta name="robots" content="index, follow" />
`;

function seedStaticHead(): void {
  document.head.innerHTML = STATIC_HEAD;
}

function meta(selector: string): string | null {
  return document.head.querySelector(selector)?.getAttribute("content") ?? null;
}

function routeJsonLd(): HTMLScriptElement[] {
  return Array.from(
    document.head.querySelectorAll<HTMLScriptElement>(
      'script[type="application/ld+json"][data-gatepass-route]',
    ),
  );
}

const EVENT_META: RouteMeta = {
  title: "Neon Nights in Jaipur · Gatepass",
  description: "14 Feb 2027 · 7:00 PM at Jawahar Kala Kendra, Jaipur. ₹1,499 per seat.",
  path: "/events/evt_neon",
  type: "article",
  jsonLd: { "@context": "https://schema.org", "@type": "Event", name: "Neon Nights" },
};

beforeEach(seedStaticHead);

describe("documentMeta — the tags one route owns", () => {
  it("sets the title, description, canonical and social tags from the route", () => {
    applyDocumentMeta(EVENT_META);

    expect(document.title).toBe(EVENT_META.title);
    expect(meta('meta[name="description"]')).toBe(EVENT_META.description);
    expect(document.head.querySelector('link[rel="canonical"]')?.getAttribute("href")).toBe(
      `${SITE_ORIGIN}/events/evt_neon`,
    );
    expect(meta('meta[property="og:title"]')).toBe(EVENT_META.title);
    expect(meta('meta[property="og:description"]')).toBe(EVENT_META.description);
    expect(meta('meta[property="og:url"]')).toBe(`${SITE_ORIGIN}/events/evt_neon`);
    expect(meta('meta[property="og:type"]')).toBe("article");
  });

  it("leaves the static image and site name alone: those are not per-route facts", () => {
    applyDocumentMeta(EVENT_META);

    expect(meta('meta[property="og:image"]')).toBe(`${SITE_ORIGIN}/og-image.png`);
    expect(meta('meta[property="og:site_name"]')).toBe("Gatepass");
  });

  it("turns the route into noindex only when asked, and back again", () => {
    applyDocumentMeta({ ...EVENT_META, noindex: true });
    expect(meta('meta[name="robots"]')).toBe("noindex, nofollow");

    applyDocumentMeta({ ...EVENT_META, path: "/", type: "website" });
    expect(meta('meta[name="robots"]')).toBe("index, follow");
  });
});

describe("documentMeta — restoring the static document", () => {
  it("puts back the title, canonical, description and social tags on reset", () => {
    applyDocumentMeta({ ...EVENT_META, noindex: true });
    resetDocumentMeta();

    expect(document.title).toBe("Gatepass — static title");
    expect(meta('meta[name="description"]')).toBe("Static description.");
    expect(document.head.querySelector('link[rel="canonical"]')?.getAttribute("href")).toBe(
      `${SITE_ORIGIN}/`,
    );
    expect(meta('meta[property="og:title"]')).toBe("Gatepass — static title");
    expect(meta('meta[property="og:description"]')).toBe("Static description.");
    expect(meta('meta[property="og:url"]')).toBe(`${SITE_ORIGIN}/`);
    expect(meta('meta[property="og:type"]')).toBe("website");
    expect(meta('meta[name="robots"]')).toBe("index, follow");
  });

  it("keeps exactly one route JSON-LD block and clears it on reset", () => {
    applyDocumentMeta(EVENT_META);
    applyDocumentMeta({ ...EVENT_META, title: "Another event", jsonLd: { "@type": "Event", name: "Another" } });

    expect(routeJsonLd()).toHaveLength(1);
    expect(JSON.parse(routeJsonLd()[0]!.textContent ?? "")).toMatchObject({
      name: "Another",
    });

    resetDocumentMeta();
    expect(routeJsonLd()).toHaveLength(0);
  });

  it("clears route JSON-LD when a route supplies none", () => {
    applyDocumentMeta(EVENT_META);
    applyDocumentMeta({ ...EVENT_META, path: "/login", jsonLd: null });

    expect(routeJsonLd()).toHaveLength(0);
  });
});

describe("documentMeta — absolute URLs", () => {
  it("builds canonical and og:url from the deployed origin, never the dev server", () => {
    expect(absoluteUrl("/")).toBe(`${SITE_ORIGIN}/`);
    expect(absoluteUrl("/login")).toBe(`${SITE_ORIGIN}/login`);
    expect(absoluteUrl("events/evt_neon")).toBe(`${SITE_ORIGIN}/events/evt_neon`);
  });
});
