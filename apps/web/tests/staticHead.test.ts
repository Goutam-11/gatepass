import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { webFile } from "./webFile";

/**
 * `index.html` is the only HTML document in the SPA. A social crawler that does
 * not run JavaScript sees exactly this file and nothing the router paints, so
 * the site-level tags are not decoration — they are the whole preview. These
 * specs read the committed file rather than a rendered page on purpose.
 */
const html = readFileSync(webFile("index.html"), "utf8");
const doc = new DOMParser().parseFromString(html, "text/html");
const SITE = "https://gatepass.goutamkumar-sharmq.workers.dev";

function meta(selector: string): string | null {
  return doc.querySelector(selector)?.getAttribute("content") ?? null;
}

function title(): string {
  return doc.querySelector("title")?.textContent?.trim() ?? "";
}

describe("index.html — the head a crawler actually receives", () => {
  it("names the product and says what it sells in the title", () => {
    expect(title()).toContain("Gatepass");
    expect(title()).toMatch(/event tickets/i);
    expect(title().length).toBeLessThanOrEqual(70);
  });

  it("writes a real description under 160 characters", () => {
    const description = meta('meta[name="description"]');

    expect(description).not.toBeNull();
    expect(description!.length).toBeGreaterThan(70);
    expect(description!.length).toBeLessThan(160);
    expect(description!).toMatch(/INR|₹/);
  });

  // The head is the product's shopfront, not this week's catalogue. A title
  // that names the seeded cities is wrong the moment the seed changes, and a
  // count ("nine events") is wrong the moment somebody publishes one.
  it("describes the product, never a city or a catalogue size", () => {
    const copy = [
      title(),
      meta('meta[name="description"]') ?? "",
      meta('meta[property="og:image:alt"]') ?? "",
      meta('meta[name="twitter:image:alt"]') ?? "",
    ];

    for (const line of copy) {
      expect(line).not.toMatch(/Jaipur|Mumbai|Bengaluru|New Delhi/i);
      expect(line).not.toMatch(/\b(nine|six|twelve)\b/i);
    }
    expect(meta('meta[property="og:image:alt"]')).toBeTruthy();
  });

  it("points the canonical at the deployed root", () => {
    expect(doc.querySelector('link[rel="canonical"]')?.getAttribute("href")).toBe(`${SITE}/`);
  });

  it("carries the complete Open Graph card", () => {
    expect(meta('meta[property="og:site_name"]')).toBe("Gatepass");
    expect(meta('meta[property="og:type"]')).toBe("website");
    expect(meta('meta[property="og:title"]')).toBe(title());
    expect(meta('meta[property="og:description"]')).toBe(
      meta('meta[name="description"]'),
    );
    expect(meta('meta[property="og:url"]')).toBe(`${SITE}/`);
    expect(meta('meta[property="og:image"]')).toBe(`${SITE}/og-image.png`);
    expect(meta('meta[property="og:image:width"]')).toBe("1200");
    expect(meta('meta[property="og:image:height"]')).toBe("630");
  });

  it("uses the large Twitter card and repeats the same copy", () => {
    expect(meta('meta[name="twitter:card"]')).toBe("summary_large_image");
    expect(meta('meta[name="twitter:title"]')).toBe(title());
    expect(meta('meta[name="twitter:description"]')).toBe(
      meta('meta[name="description"]'),
    );
    expect(meta('meta[name="twitter:image"]')).toBe(`${SITE}/og-image.png`);
  });

  it("keeps the page indexable, the theme colour and the document language", () => {
    expect(doc.documentElement.getAttribute("lang")).toBe("en");
    expect(meta('meta[name="robots"]')).toContain("index");
    expect(meta('meta[name="theme-color"]')).toBe("#f7f1e5");
  });

  it("publishes one static WebSite/Organization graph with no invented fields", () => {
    const scripts = Array.from(
      doc.querySelectorAll('script[type="application/ld+json"]'),
    );

    expect(scripts).toHaveLength(1);
    const graph = JSON.parse(scripts[0]!.textContent ?? "") as {
      "@context": string;
      "@graph": Array<Record<string, unknown>>;
    };

    expect(graph["@context"]).toBe("https://schema.org");
    const website = graph["@graph"].find((node) => node["@type"] === "WebSite");
    const organization = graph["@graph"].find((node) => node["@type"] === "Organization");

    expect(website).toMatchObject({
      name: "Gatepass",
      url: `${SITE}/`,
      inLanguage: "en",
    });
    expect(organization).toMatchObject({
      name: "Gatepass",
      url: `${SITE}/`,
    });
    expect(typeof website?.description).toBe("string");
    expect(typeof organization?.description).toBe("string");
    expect(organization?.sameAs).toEqual(["https://github.com/Goutam-11/gatepass"]);
    expect(JSON.stringify(graph)).not.toContain("undefined");
  });

  it("keeps the font preloads, the favicon and the viewport it already had", () => {
    const preloads = Array.from(doc.querySelectorAll('link[rel="preload"]')).map(
      (link) => link.getAttribute("href"),
    );

    expect(preloads).toEqual([
      "/fonts/instrument-latin.woff2",
      "/fonts/bricolage-latin.woff2",
    ]);
    expect(doc.querySelector('link[rel="icon"]')?.getAttribute("href")).toBe(
      "/favicon.svg",
    );
    expect(meta('meta[name="viewport"]')).toBe("width=device-width, initial-scale=1.0");
  });
});
