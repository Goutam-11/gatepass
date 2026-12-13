import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render } from "@testing-library/react";
import type { ReactNode } from "react";
import { MemoryRouter } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { AuthResponse, EventDto, Page } from "../src/api/types";
import { AuthProvider } from "../src/auth/AuthContext";
import { SITE_ORIGIN } from "../src/lib/documentMeta";
import { BookingsPage } from "../src/routes/BookingsPage";
import { OrganizerPage } from "../src/routes/OrganizerPage";

/**
 * Both screens are behind `RequireAuth`, and an anonymous visitor never gets to
 * paint them — the router sends them to login first. Indexing them is
 * therefore worthless at best and a login-page result at worst, so each sets
 * `noindex` and restores the static `index, follow` when it unmounts.
 */
const { mineMock, listMineMock, geoMock } = vi.hoisted(() => ({
  mineMock: vi.fn<() => Promise<Page<never>>>(),
  listMineMock: vi.fn<() => Promise<Page<EventDto>>>(),
  geoMock: vi.fn<() => { city: string | null }>(),
}));

vi.mock("../src/api/bookings", () => ({
  bookingsApi: { mine: mineMock, cancel: vi.fn() },
}));

vi.mock("../src/api/gateway", () => ({
  eventsApi: {
    mine: listMineMock,
    list: vi.fn(),
    get: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
    remove: vi.fn(),
    addSeats: vi.fn(),
    book: vi.fn(),
  },
  authApi: { login: vi.fn(), register: vi.fn(), becomeOrganizer: vi.fn() },
}));

vi.mock("../src/lib/useGeo", () => ({
  useGeo: () => geoMock(),
}));

const SESSION_KEY = "gatepass.session.v1";

function writeSession(role: "USER" | "ORGANIZER"): void {
  const session: AuthResponse = {
    token: `token-${role}`,
    user: { id: "usr_1", email: "reader@gatepass.dev", role },
  };
  localStorage.setItem(SESSION_KEY, JSON.stringify(session));
}

function emptyEvents(): Page<EventDto> {
  return { data: [], meta: { page: 1, pageSize: 48, total: 0 } };
}

function emptyBookings(): Page<never> {
  return { data: [], meta: { page: 1, pageSize: 12, total: 0 } };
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

function canonical(): string | null {
  return document.head.querySelector('link[rel="canonical"]')?.getAttribute("href") ?? null;
}

function renderPage(path: string, page: ReactNode) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });

  return render(
    <QueryClientProvider client={client}>
      <AuthProvider>
        <MemoryRouter initialEntries={[path]}>{page}</MemoryRouter>
      </AuthProvider>
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  document.head.innerHTML = STATIC_HEAD;
  localStorage.clear();
  mineMock.mockReset();
  listMineMock.mockReset();
  geoMock.mockReset();
  mineMock.mockResolvedValue(emptyBookings());
  listMineMock.mockResolvedValue(emptyEvents());
  geoMock.mockReturnValue({ city: null });
});

describe("guarded screens — noindex, and only while they are on screen", () => {
  it("marks My bookings noindex with its own title and canonical", () => {
    writeSession("USER");
    renderPage("/bookings", <BookingsPage />);

    expect(document.title).toBe("My bookings · Gatepass");
    expect(meta('meta[name="robots"]')).toBe("noindex, nofollow");
    expect(canonical()).toBe(`${SITE_ORIGIN}/bookings`);
  });

  it("marks the organizer console noindex with its own title and canonical", () => {
    writeSession("ORGANIZER");
    renderPage("/organizer", <OrganizerPage />);

    expect(document.title).toBe("Organizer console · Gatepass");
    expect(meta('meta[name="robots"]')).toBe("noindex, nofollow");
    expect(canonical()).toBe(`${SITE_ORIGIN}/organizer`);
  });

  it("restores index, follow when the guarded page unmounts", () => {
    writeSession("USER");
    const { unmount } = renderPage("/bookings", <BookingsPage />);
    expect(meta('meta[name="robots"]')).toBe("noindex, nofollow");

    unmount();

    expect(meta('meta[name="robots"]')).toBe("index, follow");
    expect(document.title).toBe("Gatepass — static title");
  });
});
