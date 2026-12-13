import { render } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";
import { SITE_ORIGIN, type RouteMeta } from "./documentMeta";
import { useDocumentMeta } from "./useDocumentMeta";

/**
 * The hook is the wiring: React calls it on mount and on a real change, and its
 * cleanup resets the head before the next component gets a turn. The specs use
 * a probe so nothing from a page component can explain the behaviour away.
 */
const STATIC_HEAD = `
  <title>Gatepass — static title</title>
  <meta name="description" content="Static description." />
  <link rel="canonical" href="https://gatepass.goutamkumar-sharmq.workers.dev/" />
  <meta property="og:type" content="website" />
  <meta property="og:title" content="Gatepass — static title" />
  <meta property="og:description" content="Static description." />
  <meta property="og:url" content="https://gatepass.goutamkumar-sharmq.workers.dev/" />
  <meta name="robots" content="index, follow" />
`;

function seedStaticHead(): void {
  document.head.innerHTML = STATIC_HEAD;
}

function MetaProbe({ meta }: { meta: RouteMeta }) {
  useDocumentMeta(meta);
  return <p>probe</p>;
}

const DASHBOARD: RouteMeta = {
  title: "Events across four cities · Gatepass",
  description: "Nine events in Jaipur, Mumbai, Bengaluru and New Delhi.",
  path: "/",
};

const LOGIN: RouteMeta = {
  title: "Sign in · Gatepass",
  description: "Sign in to book seats and see your tickets.",
  path: "/login",
};

beforeEach(seedStaticHead);

describe("useDocumentMeta — one route at a time", () => {
  it("applies the route's head on mount", () => {
    render(<MetaProbe meta={DASHBOARD} />);

    expect(document.title).toBe(DASHBOARD.title);
    expect(
      document.head.querySelector('meta[name="description"]')?.getAttribute("content"),
    ).toBe(DASHBOARD.description);
    expect(document.head.querySelector('link[rel="canonical"]')?.getAttribute("href")).toBe(
      `${SITE_ORIGIN}/`,
    );
  });

  it("replaces it when the route changes and never carries the previous title", () => {
    const { rerender } = render(<MetaProbe meta={DASHBOARD} />);
    expect(document.title).toBe(DASHBOARD.title);

    rerender(<MetaProbe meta={LOGIN} />);

    expect(document.title).toBe(LOGIN.title);
    expect(document.title).not.toContain("Events across four cities");
    expect(document.head.querySelector('link[rel="canonical"]')?.getAttribute("href")).toBe(
      `${SITE_ORIGIN}/login`,
    );
    expect(
      document.head.querySelector('meta[property="og:description"]')?.getAttribute("content"),
    ).toBe(LOGIN.description);
  });

  it("updates when a page fills in data it did not have on the first render", () => {
    const loading: RouteMeta = {
      title: "Event · Gatepass",
      description: "Event details, venue and tickets on Gatepass.",
      path: "/events/evt_neon",
    };
    const loaded: RouteMeta = {
      title: "Neon Nights in Jaipur · Gatepass",
      description: "14 Feb 2027 · 7:00 PM at Jawahar Kala Kendra, Jaipur.",
      path: "/events/evt_neon",
      type: "article",
    };

    const { rerender } = render(<MetaProbe meta={loading} />);
    expect(document.title).toBe("Event · Gatepass");

    rerender(<MetaProbe meta={loaded} />);

    expect(document.title).toBe("Neon Nights in Jaipur · Gatepass");
    expect(
      document.head.querySelector('meta[property="og:type"]')?.getAttribute("content"),
    ).toBe("article");
  });

  it("restores the static head when the page unmounts", () => {
    const { unmount } = render(<MetaProbe meta={LOGIN} />);

    unmount();

    expect(document.title).toBe("Gatepass — static title");
    expect(
      document.head.querySelector('meta[name="description"]')?.getAttribute("content"),
    ).toBe("Static description.");
    expect(document.head.querySelector('link[rel="canonical"]')?.getAttribute("href")).toBe(
      `${SITE_ORIGIN}/`,
    );
  });
});
