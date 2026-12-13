import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { EventDto, Page } from "../src/api/types";
import { AuthProvider } from "../src/auth/AuthContext";
import { SITE_ORIGIN } from "../src/lib/documentMeta";
import { EventPage } from "../src/routes/EventPage";

/**
 * The event page is the one route whose head cannot be written before the
 * query answers: the title is the event's name, the description is its date,
 * venue and price, and the Event graph is built from the DTO. This spec reads
 * the head before and after that answer.
 */
const { getMock, listMock } = vi.hoisted(() => ({
  getMock: vi.fn<(id: string) => Promise<EventDto>>(),
  listMock: vi.fn<() => Promise<Page<EventDto>>>(),
}));

vi.mock("../src/api/gateway", () => ({
  eventsApi: { get: getMock, list: listMock },
  authApi: { login: vi.fn(), register: vi.fn(), becomeOrganizer: vi.fn() },
}));

const FUTURE = "2099-02-14T13:30:00.000Z";

function makeEvent(overrides: Partial<EventDto> = {}): EventDto {
  return {
    id: "evt_neon",
    code: "GP-NEON",
    name: "Neon Nights: Synthwave Live",
    venue: "Jawahar Kala Kendra, Jaipur",
    city: "Jaipur",
    category: "concert",
    startsAt: FUTURE,
    pricePaise: 149_900,
    currency: "INR",
    imageUrl: "https://images.example.test/neon.jpg",
    seatsTotal: 240,
    seatsAvailable: 37,
    organizerId: "usr_organizer",
    createdAt: "2026-12-01T00:00:00.000Z",
    updatedAt: "2026-12-01T00:00:00.000Z",
    ...overrides,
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

function routeJsonLd(): Record<string, unknown> | null {
  const script = document.head.querySelector(
    'script[type="application/ld+json"][data-gatepass-route]',
  );

  return script === null ? null : (JSON.parse(script.textContent ?? "") as Record<string, unknown>);
}

function renderEventPage() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });

  return render(
    <QueryClientProvider client={client}>
      <AuthProvider>
        <MemoryRouter initialEntries={["/events/evt_neon"]}>
          <Routes>
            <Route path="/events/:id" element={<EventPage />} />
          </Routes>
        </MemoryRouter>
      </AuthProvider>
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  document.head.innerHTML = STATIC_HEAD;
  getMock.mockReset();
  listMock.mockReset();
  getMock.mockResolvedValue(makeEvent());
  listMock.mockResolvedValue({ data: [], meta: { page: 1, pageSize: 6, total: 0 } });
});

describe("event page — its head follows the event it found", () => {
  it("shows a neutral title while the event is still loading", () => {
    getMock.mockReturnValue(new Promise<EventDto>(() => {}));
    renderEventPage();

    expect(document.title).toBe("Event · Gatepass");
    expect(meta('meta[name="description"]')).toBe(
      "Event details, venue and tickets on Gatepass.",
    );
  });

  it("titles the page with the event's name and city once it arrives", async () => {
    renderEventPage();

    await screen.findByRole("heading", { level: 1, name: "Neon Nights: Synthwave Live" });

    expect(document.title).toBe("Neon Nights: Synthwave Live in Jaipur · Gatepass");
    expect(meta('meta[name="description"]')).toContain("14 Feb 2099 · 7:00 PM");
    expect(meta('meta[name="description"]')).toContain("₹1,499 per seat");
    expect(document.head.querySelector('link[rel="canonical"]')?.getAttribute("href")).toBe(
      `${SITE_ORIGIN}/events/evt_neon`,
    );
    expect(meta('meta[property="og:url"]')).toBe(`${SITE_ORIGIN}/events/evt_neon`);
    expect(meta('meta[property="og:type"]')).toBe("article");
  });

  it("publishes the Event graph with the date, place and numeric rupee offer", async () => {
    renderEventPage();

    await screen.findByRole("heading", { level: 1, name: "Neon Nights: Synthwave Live" });

    const graph = routeJsonLd();

    expect(graph).not.toBeNull();
    expect(graph).toMatchObject({
      "@context": "https://schema.org",
      "@type": "Event",
      name: "Neon Nights: Synthwave Live",
      startDate: FUTURE,
      eventStatus: "https://schema.org/EventScheduled",
      location: {
        "@type": "Place",
        name: "Jawahar Kala Kendra, Jaipur",
        address: { addressLocality: "Jaipur", addressCountry: "IN" },
      },
      offers: {
        "@type": "Offer",
        price: 1499,
        priceCurrency: "INR",
        url: `${SITE_ORIGIN}/events/evt_neon`,
      },
    });
    expect(JSON.stringify(graph)).not.toContain("undefined");
  });

  it("replaces the loading JSON-LD instead of stacking a second block", async () => {
    renderEventPage();

    await screen.findByRole("heading", { level: 1, name: "Neon Nights: Synthwave Live" });

    expect(
      document.head.querySelectorAll('script[type="application/ld+json"][data-gatepass-route]'),
    ).toHaveLength(1);
  });
});
