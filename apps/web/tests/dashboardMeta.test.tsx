import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { EventDto, EventFilters, Page } from "../src/api/types";
import { AuthProvider } from "../src/auth/AuthContext";
import { SITE_ORIGIN } from "../src/lib/documentMeta";
import { DashboardPage } from "../src/routes/DashboardPage";

/**
 * The dashboard is the site's front door: `/` in the sitemap and the URL a
 * search result usually lands on. Its head must describe the whole catalogue,
 * not one event, and it must not carry an Event graph.
 */
const { listMock, geoMock } = vi.hoisted(() => ({
  listMock: vi.fn<(filters: EventFilters) => Promise<Page<EventDto>>>(),
  geoMock: vi.fn<() => { city: string | null }>(),
}));

vi.mock("../src/api/gateway", () => ({
  eventsApi: { list: listMock, get: vi.fn() },
  authApi: { login: vi.fn(), register: vi.fn(), becomeOrganizer: vi.fn() },
}));

vi.mock("../src/lib/useGeo", () => ({
  useGeo: () => geoMock(),
}));

function page(events: EventDto[]): Page<EventDto> {
  return { data: events, meta: { page: 1, pageSize: 48, total: events.length } };
}

function makeEvent(): EventDto {
  return {
    id: "evt_neon",
    code: "GP-NEON",
    name: "Neon Nights: Synthwave Live",
    venue: "Jawahar Kala Kendra, Jaipur",
    city: "Jaipur",
    category: "concert",
    startsAt: "2099-02-14T13:30:00.000Z",
    pricePaise: 149_900,
    currency: "INR",
    imageUrl: null,
    seatsTotal: 240,
    seatsAvailable: 37,
    organizerId: "usr_organizer",
    createdAt: "2026-12-01T00:00:00.000Z",
    updatedAt: "2026-12-01T00:00:00.000Z",
  };
}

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

function meta(selector: string): string | null {
  return document.head.querySelector(selector)?.getAttribute("content") ?? null;
}

function renderDashboard() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 } },
  });

  return render(
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <MemoryRouter initialEntries={["/"]}>
          <Routes>
            <Route path="/" element={<DashboardPage />} />
          </Routes>
        </MemoryRouter>
      </AuthProvider>
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  document.head.innerHTML = STATIC_HEAD;
  listMock.mockReset();
  geoMock.mockReset();
  geoMock.mockReturnValue({ city: null });
  listMock.mockResolvedValue(page([makeEvent()]));
  vi.stubGlobal("matchMedia", (query: string) => ({
    matches: query.includes("reduced-motion"),
    media: query,
    onchange: null,
    addListener: vi.fn(),
    removeListener: vi.fn(),
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    dispatchEvent: vi.fn(),
  }));
});

describe("dashboard — the catalogue's head", () => {
  it("titles the root with what the product does, not which cities it has", () => {
    renderDashboard();

    expect(document.title).toBe("Find your next night out · Gatepass");
    expect(meta('meta[name="description"]')).toContain("INR");
    expect(meta('meta[name="description"]')!.length).toBeLessThan(160);

    // The catalogue decides its own cities at runtime; the page's copy must not
    // bake one in, or it lies as soon as the next event is published elsewhere.
    const copy = [document.title, meta('meta[name="description"]') ?? ""];
    for (const line of copy) {
      expect(line).not.toMatch(/Jaipur|Mumbai|Bengaluru|New Delhi/i);
      expect(line).not.toMatch(/\b(nine|six|twelve)\b/i);
    }
  });

  it("canonicalises the filtered root to the bare origin, not a dev server", () => {
    renderDashboard();

    expect(
      document.head.querySelector('link[rel="canonical"]')?.getAttribute("href"),
    ).toBe(`${SITE_ORIGIN}/`);
    expect(meta('meta[property="og:url"]')).toBe(`${SITE_ORIGIN}/`);
    expect(meta('meta[property="og:type"]')).toBe("website");
    expect(meta('meta[name="robots"]')).toBe("index, follow");
  });

  it("does not emit Event JSON-LD on a list page", () => {
    renderDashboard();

    expect(
      document.head.querySelectorAll('script[type="application/ld+json"][data-gatepass-route]'),
    ).toHaveLength(0);
  });
});
