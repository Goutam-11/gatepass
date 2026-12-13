import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { webFile } from "./webFile";

/**
 * These two files are served by Cloudflare Static Assets straight from
 * `apps/web/public/`, next to the SPA fallback. The sitemap lists the nine
 * seeded event pages by the ids the live API returns; a `npm run seed:reset`
 * regenerates those ids, which is why docs/SEO.md carries the command that
 * rebuilds this file.
 */
const SITE = "https://gatepass.goutamkumar-sharmq.workers.dev";
const LAST_MOD = "2026-12-13";

const robots = readFileSync(webFile("public/robots.txt"), "utf8");
const sitemap = readFileSync(webFile("public/sitemap.xml"), "utf8");
const sitemapDoc = new DOMParser().parseFromString(sitemap, "application/xml");
const urls = Array.from(sitemapDoc.getElementsByTagName("url"));

function locs(): string[] {
  return urls.map((url) => url.getElementsByTagName("loc")[0]?.textContent ?? "");
}

function field(url: Element, tag: string): string {
  return url.getElementsByTagName(tag)[0]?.textContent ?? "";
}

describe("robots.txt — public pages in, session pages out", () => {
  it("allows the public site and disallows only the two session pages", () => {
    expect(robots).toContain("User-agent: *");
    expect(robots).toContain("Allow: /");
    expect(robots).toContain("Disallow: /bookings");
    expect(robots).toContain("Disallow: /organizer");
    expect(robots).not.toContain("Disallow: /\n");
  });

  it("points at the absolute sitemap", () => {
    expect(robots).toContain(`Sitemap: ${SITE}/sitemap.xml`);
  });
});

describe("sitemap.xml — the pages a crawler may index", () => {
  it("lists the three public pages plus the nine real event pages", () => {
    const urls = locs();

    expect(urls).toHaveLength(12);
    expect(urls.slice(0, 3)).toEqual([`${SITE}/`, `${SITE}/login`, `${SITE}/register`]);

    const eventUrls = urls.slice(3);
    const ids = eventUrls.map((url) => url.replace(`${SITE}/events/`, ""));

    expect(new Set(ids).size).toBe(9);
    for (const id of ids) {
      expect(id).toMatch(
        /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/,
      );
    }
  });

  it("never lists a page that needs a session", () => {
    const urls = locs();

    expect(urls).not.toContain(`${SITE}/bookings`);
    expect(urls).not.toContain(`${SITE}/organizer`);
  });

  it("dates every entry with the export date and gives each a sane hint", () => {
    const allowed = new Set(["daily", "weekly", "monthly", "yearly"]);

    for (const url of urls) {
      expect(field(url, "lastmod")).toBe(LAST_MOD);
      expect(allowed.has(field(url, "changefreq"))).toBe(true);

      const priority = Number(field(url, "priority"));
      expect(priority).toBeGreaterThan(0);
      expect(priority).toBeLessThanOrEqual(1);
    }

    expect(field(urls[0]!, "priority")).toBe("1.0");
  });

  it("is well-formed urlset XML with the sitemap namespace", () => {
    expect(sitemapDoc.getElementsByTagName("parsererror")).toHaveLength(0);
    expect(sitemapDoc.documentElement.tagName).toBe("urlset");
    expect(sitemapDoc.documentElement.getAttribute("xmlns")).toBe(
      "http://www.sitemaps.org/schemas/sitemap/0.9",
    );
  });
});
