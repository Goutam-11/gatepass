/**
 * The runtime half of the document head.
 *
 * `apps/web/index.html` owns the site-level head because social crawlers do not
 * run JavaScript. Google and Bing do, so a route may replace the title,
 * description, canonical and social tags while it is mounted. This module
 * snapshots the static baseline on first use and restores it, so a route can
 * never inherit another route's title.
 *
 * `og:image` and `og:site_name` are deliberately not per-route: they are the
 * card a non-JS crawler will actually show, and a runtime override cannot reach
 * that crawler. See docs/SEO.md.
 */
export const SITE_ORIGIN = "https://gatepass.goutamkumar-sharmq.workers.dev";

const ROUTE_JSON_LD_SELECTOR = 'script[type="application/ld+json"][data-gatepass-route]';

export interface RouteMeta {
  /** The document title, including the product name. */
  title: string;
  /** A real sentence, kept under 160 characters. */
  description: string;
  /** The route's path, e.g. `/events/evt_1`; the origin is added here. */
  path: string;
  /** `website` for list pages, `article` for an event page. */
  type?: "website" | "article";
  /** Guarded pages use this: they need a session and only show a redirect. */
  noindex?: boolean;
  /** Structured data for this route; null or absent clears the previous one. */
  jsonLd?: Record<string, unknown> | null;
}

interface ManagedTag {
  selector: string;
  attribute: "content" | "href";
  element: "meta" | "link";
  keyAttribute: "name" | "property" | "rel";
  keyValue: string;
}

const DESCRIPTION: ManagedTag = {
  selector: 'meta[name="description"]',
  attribute: "content",
  element: "meta",
  keyAttribute: "name",
  keyValue: "description",
};

const CANONICAL: ManagedTag = {
  selector: 'link[rel="canonical"]',
  attribute: "href",
  element: "link",
  keyAttribute: "rel",
  keyValue: "canonical",
};

const OG_TITLE: ManagedTag = {
  selector: 'meta[property="og:title"]',
  attribute: "content",
  element: "meta",
  keyAttribute: "property",
  keyValue: "og:title",
};

const OG_DESCRIPTION: ManagedTag = {
  selector: 'meta[property="og:description"]',
  attribute: "content",
  element: "meta",
  keyAttribute: "property",
  keyValue: "og:description",
};

const OG_URL: ManagedTag = {
  selector: 'meta[property="og:url"]',
  attribute: "content",
  element: "meta",
  keyAttribute: "property",
  keyValue: "og:url",
};

const OG_TYPE: ManagedTag = {
  selector: 'meta[property="og:type"]',
  attribute: "content",
  element: "meta",
  keyAttribute: "property",
  keyValue: "og:type",
};

const ROBOTS: ManagedTag = {
  selector: 'meta[name="robots"]',
  attribute: "content",
  element: "meta",
  keyAttribute: "name",
  keyValue: "robots",
};

const MANAGED: ManagedTag[] = [
  DESCRIPTION,
  CANONICAL,
  OG_TITLE,
  OG_DESCRIPTION,
  OG_URL,
  OG_TYPE,
  ROBOTS,
];

interface StaticHead {
  title: string;
  values: Map<string, string | null>;
}

let baseline: StaticHead | null = null;

function ensureTag(tag: ManagedTag): Element {
  const existing = document.head.querySelector(tag.selector);
  if (existing !== null) {
    return existing;
  }

  const element = document.createElement(tag.element);
  element.setAttribute(tag.keyAttribute, tag.keyValue);
  document.head.append(element);
  return element;
}

function setManaged(tag: ManagedTag, value: string): void {
  ensureTag(tag).setAttribute(tag.attribute, value);
}

function staticHead(): StaticHead {
  if (baseline !== null) {
    return baseline;
  }

  baseline = {
    title: document.title,
    values: new Map(
      MANAGED.map((tag) => [
        tag.selector,
        document.head.querySelector(tag.selector)?.getAttribute(tag.attribute) ?? null,
      ]),
    ),
  };

  return baseline;
}

function restoreManaged(tag: ManagedTag): void {
  const value = staticHead().values.get(tag.selector) ?? null;

  if (value === null) {
    document.head.querySelector(tag.selector)?.remove();
    return;
  }

  setManaged(tag, value);
}

function applyRouteJsonLd(jsonLd: Record<string, unknown> | null): void {
  for (const script of document.head.querySelectorAll(ROUTE_JSON_LD_SELECTOR)) {
    script.remove();
  }

  if (jsonLd === null) {
    return;
  }

  const script = document.createElement("script");
  script.type = "application/ld+json";
  script.setAttribute("data-gatepass-route", "");
  script.textContent = JSON.stringify(jsonLd);
  document.head.append(script);
}

/** The canonical absolute URL for a route path on the deployed origin. */
export function absoluteUrl(path: string): string {
  const rooted = path.startsWith("/") ? path : `/${path}`;
  return new URL(rooted, SITE_ORIGIN).toString();
}

/** Replace the route-owned tags, then append this route's JSON-LD (one at most). */
export function applyDocumentMeta(meta: RouteMeta): void {
  const head = staticHead();

  document.title = meta.title;
  setManaged(DESCRIPTION, meta.description);
  setManaged(CANONICAL, absoluteUrl(meta.path));
  setManaged(OG_TITLE, meta.title);
  setManaged(OG_DESCRIPTION, meta.description);
  setManaged(OG_URL, absoluteUrl(meta.path));
  setManaged(OG_TYPE, meta.type ?? "website");
  setManaged(
    ROBOTS,
    meta.noindex === true
      ? "noindex, nofollow"
      : head.values.get(ROBOTS.selector) ?? "index, follow",
  );
  applyRouteJsonLd(meta.jsonLd ?? null);
}

/** Put the document back exactly as `index.html` shipped it. */
export function resetDocumentMeta(): void {
  document.title = staticHead().title;

  for (const tag of MANAGED) {
    restoreManaged(tag);
  }

  applyRouteJsonLd(null);
}
