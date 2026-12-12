import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, useLocation } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { EventDto, EventFilters, Page, PageMeta } from "../../api/types";
import { AuthProvider } from "../../auth/AuthContext";
import { DashboardPage } from "../../routes/DashboardPage";

/**
 * The dashboard never talks to a real Worker in tests: `eventsApi` is the seam
 * and every spec drives it with a stub page. `listMock` is hoisted so the
 * `vi.mock` factory can close over it before the module graph loads.
 */
const { listMock } = vi.hoisted(() => ({
  listMock: vi.fn<(filters: EventFilters) => Promise<Page<EventDto>>>(),
}));

vi.mock("../../api/gateway", () => ({
  eventsApi: {
    list: listMock,
    mine: vi.fn(),
    create: vi.fn(),
    book: vi.fn(),
  },
  authApi: {
    register: vi.fn(),
    login: vi.fn(),
    becomeOrganizer: vi.fn(),
  },
}));

function makeEvent(overrides: Partial<EventDto> = {}): EventDto {
  return {
    id: "evt_neon",
    code: "GP-NEON-NIGHTS",
    name: "Neon Nights: Synthwave Live",
    venue: "Jawahar Kala Kendra, Jaipur",
    category: "concert",
    startsAt: "2027-02-14T13:30:00.000Z",
    pricePaise: 149900,
    currency: "INR",
    imageUrl: null,
    seatsTotal: 240,
    seatsAvailable: 37,
    organizerId: "org_1",
    createdAt: "2026-12-01T00:00:00.000Z",
    updatedAt: "2026-12-01T00:00:00.000Z",
    ...overrides,
  };
}

function makePage(data: EventDto[], meta: Partial<PageMeta> = {}): Page<EventDto> {
  return {
    data,
    meta: { page: 1, pageSize: 12, total: data.length, ...meta },
  };
}

function LocationProbe() {
  const location = useLocation();
  return <span data-testid="location">{`${location.pathname}${location.search}`}</span>;
}

function renderDashboard(entry = "/") {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 } },
  });

  return render(
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <MemoryRouter initialEntries={[entry]}>
          <LocationProbe />
          <DashboardPage />
        </MemoryRouter>
      </AuthProvider>
    </QueryClientProvider>,
  );
}

function currentLocation(): string {
  return screen.getByTestId("location").textContent ?? "";
}

beforeEach(() => {
  listMock.mockReset();
  listMock.mockResolvedValue(makePage([makeEvent()]));
});

describe("Dashboard — the URL is the source of truth for filters", () => {
  it("writes a debounced search term to the URL", async () => {
    const user = userEvent.setup();
    renderDashboard();

    await user.type(screen.getByPlaceholderText("Search events, venues…"), "neon");

    await waitFor(() => expect(currentLocation()).toBe("/?q=neon"), { timeout: 1500 });
  });

  it("restores q, page and pageSize from the URL on mount", async () => {
    renderDashboard("/?q=neon&page=2&pageSize=24");

    await waitFor(() =>
      expect(listMock).toHaveBeenCalledWith(
        expect.objectContaining({ q: "neon", page: 2, pageSize: 24 }),
      ),
    );
    expect(screen.getByPlaceholderText("Search events, venues…")).toHaveValue("neon");
  });

  it("drops an invalid category and clamps pageSize and page", async () => {
    renderDashboard("/?category=banana&pageSize=999&page=0");

    await waitFor(() => expect(listMock).toHaveBeenCalled());

    const filters = listMock.mock.calls[0]?.[0];
    expect(filters).toMatchObject({ page: 1, pageSize: 48 });
    expect(filters).not.toHaveProperty("category");
  });
});
