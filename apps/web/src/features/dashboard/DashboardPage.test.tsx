import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes, useLocation } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError } from "../../api/client";
import type { EventDto, EventFilters, Page } from "../../api/types";
import { AuthProvider } from "../../auth/AuthContext";
import { DashboardPage } from "../../routes/DashboardPage";
import { makeEvent, makePage } from "./testData";

/**
 * The dashboard never talks to a real Worker in tests: `eventsApi` is the seam
 * and every spec drives it with a stub page. `listMock` is hoisted so the
 * `vi.mock` factory can close over it before the module graph loads.
 */
const { listMock, geoMock } = vi.hoisted(() => ({
  listMock: vi.fn<(filters: EventFilters) => Promise<Page<EventDto>>>(),
  geoMock: vi.fn<() => { city: string | null }>(),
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

// The detected city is the shell's, not the page's; the dashboard only reads it.
vi.mock("../../lib/useGeo", () => ({
  useGeo: () => geoMock(),
}));

type PageResponse = Page<EventDto> | Promise<Page<EventDto>> | Error;

const CITY_PAGE_SIZE = 48;

/** The city list asks without a page; the grid always asks with one. */
function isCatalogueQuery(filters: EventFilters): boolean {
  return filters.page === undefined;
}

let catalogue: EventDto[] = [];
let pageQueue: PageResponse[] = [];
let pageFallback: PageResponse = makePage([makeEvent()]);

function cataloguePage(events: EventDto[]): Page<EventDto> {
  return makePage(events, { pageSize: CITY_PAGE_SIZE, total: events.length });
}

function queuePages(...responses: PageResponse[]): void {
  pageQueue.push(...responses);
}

function nextPageResponse(): Promise<Page<EventDto>> {
  const response = pageQueue.shift() ?? pageFallback;
  if (response instanceof Error) {
    return Promise.reject(response);
  }

  return Promise.resolve(response);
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
          <Routes>
            <Route path="/" element={<DashboardPage />} />
            <Route path="*" element={<div>elsewhere</div>} />
          </Routes>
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
  geoMock.mockReset();
  geoMock.mockReturnValue({ city: null });
  catalogue = [makeEvent()];
  pageQueue = [];
  pageFallback = makePage([makeEvent()]);

  // The typed headline has its own spec; here the hero is static, so every
  // dashboard assertion stays deterministic.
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

  listMock.mockImplementation((filters) =>
    isCatalogueQuery(filters) ? Promise.resolve(cataloguePage(catalogue)) : nextPageResponse(),
  );
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("Dashboard — the URL is the source of truth for filters", () => {
  it("writes a debounced search term to the URL", async () => {
    const user = userEvent.setup();
    renderDashboard();

    await user.type(screen.getByPlaceholderText("Search events, venues…"), "neon");

    await waitFor(() => expect(currentLocation()).toBe("/?q=neon"), { timeout: 1500 });
  });

  it("keeps the typed word in the field while the debounce settles", async () => {
    // user-event needs the clock to keep ticking under fake timers; the debounce
    // is still advanced by hand, so the burst below is deterministic.
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      const user = userEvent.setup({ delay: null });
      renderDashboard();
      await act(async () => {});

      const input = screen.getByPlaceholderText("Search events, venues…");
      await user.type(input, "n");
      expect(input).toHaveValue("n");
      await user.type(input, "e");
      expect(input).toHaveValue("ne");
      await user.type(input, "o");
      expect(input).toHaveValue("neo");

      await act(async () => {
        await vi.advanceTimersByTimeAsync(1000);
      });

      // The field never flickers back to the stale URL value, and the burst is
      // one URL write and one list request — not one per keystroke.
      expect(input).toHaveValue("neo");
      expect(currentLocation()).toBe("/?q=neo");
      const pageCalls = listMock.mock.calls.filter(([applied]) => applied.page !== undefined);
      expect(pageCalls).toHaveLength(2);
      expect(pageCalls.filter(([applied]) => applied.q === "neo")).toHaveLength(1);
    } finally {
      vi.useRealTimers();
    }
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

    const filters = listMock.mock.calls.find(([applied]) => applied.page !== undefined)?.[0];
    expect(filters).toMatchObject({ page: 1, pageSize: 48 });
    expect(filters).not.toHaveProperty("category");
  });
});

describe("Dashboard — event cards", () => {
  it("renders the anatomy the spec pins: stamped date, title, venue, time, price and seats", async () => {
    renderDashboard();

    const heading = await screen.findByRole("heading", {
      name: "Neon Nights: Synthwave Live",
    });
    expect(heading).toBeInTheDocument();

    // The design pass splits the old one-line eyebrow into a date stamped on the
    // artwork and two meta lines, so the card reads top-down: stamp, title,
    // venue, time. This pins that anatomy rather than a single joined string.
    const card = heading.closest("article");
    expect(card).not.toBeNull();
    const scope = within(card as HTMLElement);

    expect(scope.getByText("14")).toBeInTheDocument();
    expect(scope.getByText("FEB")).toBeInTheDocument();
    expect(scope.getByText("Jawahar Kala Kendra, Jaipur")).toBeInTheDocument();
    expect(scope.getByText("14 Feb 2027 · 7:00 PM")).toBeInTheDocument();
    expect(scope.getByText("₹1,499")).toBeInTheDocument();
    expect(scope.getByText("37 of 240 seats left")).toBeInTheDocument();
    expect(scope.getByRole("button", { name: "Book tickets" })).toBeEnabled();
  });

  it("keeps a sold-out and a started event listed, each with a disabled reason", async () => {
    listMock.mockResolvedValue(
      makePage([
        makeEvent({
          id: "evt_sold_out",
          name: "Founders Table 2027",
          startsAt: "2027-03-02T04:00:00.000Z",
          seatsAvailable: 0,
        }),
        makeEvent({
          id: "evt_started",
          name: "Yesterday Live",
          startsAt: "2026-01-01T13:30:00.000Z",
          seatsAvailable: 5,
        }),
      ]),
    );

    renderDashboard();

    const soldOut = await screen.findByRole("button", { name: "Sold out" });
    expect(soldOut).toBeDisabled();
    expect(screen.getByRole("button", { name: "Booking closed" })).toBeDisabled();
    expect(screen.getByText("Founders Table 2027")).toBeInTheDocument();
    expect(screen.getByText("Yesterday Live")).toBeInTheDocument();
  });

  it("sends a signed-out booker to login with the current path as returnTo", async () => {
    const user = userEvent.setup();
    renderDashboard("/?category=concert");

    await user.click(await screen.findByRole("button", { name: "Book tickets" }));

    await waitFor(() =>
      expect(currentLocation()).toBe("/login?returnTo=%2F%3Fcategory%3Dconcert"),
    );
  });
});

describe("Dashboard — the hero sells the platform, not the catalogue", () => {
  it("carries platform copy and none of the current catalogue's numbers", async () => {
    // A full page of six events: if the hero still read the query, these
    // markers would appear in it.
    listMock.mockResolvedValue(
      makePage([makeEvent({ seatsAvailable: 0 })], { total: 6, pageSize: 12 }),
    );

    renderDashboard();

    // The city comes from the catalogue query, so the headline settles a beat
    // after the hero mounts.
    const title = await screen.findByRole("heading", {
      level: 1,
      name: "Find your next night out in Jaipur.",
    });
    expect(title).toBeInTheDocument();

    const hero = screen.getByRole("region", {
      name: "Find your next night out in Jaipur.",
    });
    const scope = within(hero);
    // One city in the catalogue → the typed slot renders it statically.
    expect(screen.getByTestId("typewriter")).toHaveTextContent("Jaipur");
    expect(scope.getByText("The city's ticket desk")).toBeInTheDocument();
    expect(
      scope.getByText(
        "Gatepass is Jaipur's ticket desk: browse what's on, hold your seats the moment you confirm, and cancel without a phone call. Organisers publish in minutes.",
      ),
    ).toBeInTheDocument();

    // Three promises in the stats row, not three numbers.
    expect(scope.getByText("Seats held instantly")).toBeInTheDocument();
    expect(scope.getByText("on confirm")).toBeInTheDocument();
    expect(scope.getByText("Free cancellation")).toBeInTheDocument();
    expect(scope.getByText("before the event")).toBeInTheDocument();
    expect(scope.getByText("INR, all fees in")).toBeInTheDocument();
    expect(scope.getByText("UPI & cards")).toBeInTheDocument();

    // The old, catalogue-derived hero: every marker gone.
    expect(scope.queryByText("Six nights out.")).not.toBeInTheDocument();
    expect(scope.queryByText(/six events/i)).not.toBeInTheDocument();
    expect(scope.queryByText(/sold out/i)).not.toBeInTheDocument();
    expect(scope.queryByText("₹599+")).not.toBeInTheDocument();
    expect(scope.queryByText(/events on sale/i)).not.toBeInTheDocument();
    expect(hero.textContent).not.toContain("₹");
  });

  it("makes the two ways in ticket-shaped controls", async () => {
    renderDashboard();

    const browse = screen.getByRole("link", { name: "Browse events" });
    expect(browse).toHaveAttribute("href", "#events");
    expect(browse.className).toContain("btn-ticket");
    expect(browse.querySelector("svg")).toHaveAttribute("aria-hidden", "true");

    const bookings = screen.getByRole("link", { name: "My bookings" });
    expect(bookings).toHaveAttribute("href", "/bookings");
    expect(bookings.className).toContain("btn-ticket");
    expect(bookings.querySelector("svg")).toHaveAttribute("aria-hidden", "true");
  });

  it("gives the card's booking action the same notch", async () => {
    renderDashboard();

    const book = await screen.findByRole("button", { name: "Book tickets" });

    expect(book.className).toContain("btn-ticket-sm");
  });
});


describe("Dashboard — the city, as data", () => {
  it("starts the typed headline with the detected city when it has events", async () => {
    geoMock.mockReturnValue({ city: "Udaipur" });
    catalogue = [
      makeEvent(),
      makeEvent({ id: "evt_udai", code: "GP-UDAI", name: "Lakeside Live", city: "Udaipur" }),
    ];

    renderDashboard();

    expect(
      await screen.findByRole("heading", {
        level: 1,
        name: "Find your next night out in Udaipur.",
      }),
    ).toBeInTheDocument();
    expect(screen.getByTestId("typewriter")).toHaveTextContent("Udaipur");
  });

  it("writes a chosen city to the URL and requests it", async () => {
    const user = userEvent.setup();
    catalogue = [
      makeEvent(),
      makeEvent({ id: "evt_udai", code: "GP-UDAI", name: "Lakeside Live", city: "Udaipur" }),
    ];
    renderDashboard();

    await screen.findByRole("heading", { name: "Neon Nights: Synthwave Live" });
    expect(screen.getByRole("button", { name: "City" })).toHaveTextContent("All cities");

    await user.click(screen.getByRole("button", { name: "City" }));
    await user.click(screen.getByRole("option", { name: "Udaipur" }));

    await waitFor(() => expect(currentLocation()).toBe("/?city=Udaipur"));
    await waitFor(() =>
      expect(listMock).toHaveBeenLastCalledWith(expect.objectContaining({ city: "Udaipur" })),
    );
  });

  it("preselects the detected city without writing it into the URL", async () => {
    const user = userEvent.setup();
    geoMock.mockReturnValue({ city: "Jaipur" });
    renderDashboard();

    await waitFor(() =>
      expect(screen.getByRole("button", { name: "City" })).toHaveTextContent("Jaipur"),
    );
    await waitFor(() =>
      expect(listMock).toHaveBeenLastCalledWith(expect.objectContaining({ city: "Jaipur" })),
    );
    expect(currentLocation()).toBe("/");

    // A later, unrelated filter must not smuggle the preset into the URL.
    await user.click(screen.getByRole("button", { name: "Concert" }));

    await waitFor(() => expect(currentLocation()).toBe("/?category=concert"));
    await waitFor(() =>
      expect(listMock).toHaveBeenLastCalledWith(
        expect.objectContaining({ category: "concert", city: "Jaipur" }),
      ),
    );
  });

  it("keeps All cities when the detected city has no events", async () => {
    geoMock.mockReturnValue({ city: "Pune" });
    renderDashboard();

    await waitFor(() => expect(listMock).toHaveBeenCalledWith({ pageSize: CITY_PAGE_SIZE }));
    expect(screen.getByRole("button", { name: "City" })).toHaveTextContent("All cities");
    expect(currentLocation()).toBe("/");

    const pageCalls = listMock.mock.calls.filter(([applied]) => applied.page !== undefined);
    expect(pageCalls.every(([applied]) => applied.city === undefined)).toBe(true);
  });
});

describe("Dashboard — loading, empty and error states", () => {
  it("shows exactly six skeleton cards while loading and no spinner", async () => {
    listMock.mockReturnValue(new Promise<Page<EventDto>>(() => undefined));

    renderDashboard();

    expect(await screen.findAllByTestId("event-card-skeleton")).toHaveLength(6);
    expect(screen.queryByRole("progressbar")).not.toBeInTheDocument();
    expect(screen.queryByText("Loading…")).not.toBeInTheDocument();
  });

  it("shows the empty state and Clear filters returns to an unfiltered URL", async () => {
    const user = userEvent.setup();
    listMock.mockResolvedValue(makePage([]));

    renderDashboard("/?q=ghost&category=concert");

    expect(await screen.findByText("No events match those filters.")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Clear filters" }));

    await waitFor(() => expect(currentLocation()).toBe("/"));
    await waitFor(() => {
      expect(listMock.mock.lastCall?.[0]).toMatchObject({ page: 1, pageSize: 12 });
      expect(listMock.mock.lastCall?.[0]).not.toHaveProperty("q");
      expect(listMock.mock.lastCall?.[0]).not.toHaveProperty("category");
    });
  });

  it("does not flash the empty state while the next filter is still loading", async () => {
    const user = userEvent.setup();
    queuePages(makePage([]), new Promise<Page<EventDto>>(() => undefined));

    renderDashboard("/?q=ghost");
    expect(await screen.findByText("No events match those filters.")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Concert" }));

    expect(screen.queryByText("No events match those filters.")).not.toBeInTheDocument();
    expect(screen.getAllByTestId("event-card-skeleton")).toHaveLength(6);
  });

  it("keeps the current cards on screen while the next page loads", async () => {
    const user = userEvent.setup();

    let release: (page: Page<EventDto>) => void = () => undefined;
    const nextPage = new Promise<Page<EventDto>>((resolve) => {
      release = resolve;
    });
    queuePages(makePage([makeEvent()]), nextPage);

    renderDashboard();
    expect(
      await screen.findByRole("heading", { name: "Neon Nights: Synthwave Live" }),
    ).toBeInTheDocument();

    await user.type(screen.getByPlaceholderText("Search events, venues…"), "neo");
    await waitFor(() => expect(currentLocation()).toBe("/?q=neo"), { timeout: 2000 });

    // The previous answer stays mounted and the grid marks itself busy; no
    // skeleton takes the page over while the filter is in flight.
    const grid = screen.getByTestId("event-grid");
    expect(grid).toHaveAttribute("aria-busy", "true");
    expect(grid.className).toContain("opacity-60");
    expect(
      within(grid).getByRole("heading", { name: "Neon Nights: Synthwave Live" }),
    ).toBeInTheDocument();
    expect(screen.queryByTestId("event-card-skeleton")).not.toBeInTheDocument();

    await act(async () => {
      release(makePage([makeEvent()]));
    });

    await waitFor(() => expect(grid).toHaveAttribute("aria-busy", "false"));
    expect(grid.className).not.toContain("opacity-60");
  });

  it("shows the fixed list error without the driver message, and Retry refetches", async () => {
    const user = userEvent.setup();
    queuePages(
      new ApiError(500, "INTERNAL_ERROR", "driver leaked the connection string"),
      makePage([makeEvent()]),
    );

    renderDashboard();

    expect(await screen.findByText("We couldn't load events.")).toBeInTheDocument();
    expect(screen.queryByText(/driver leaked/)).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Retry" }));

    expect(
      await screen.findByRole("heading", { name: "Neon Nights: Synthwave Live" }),
    ).toBeInTheDocument();
  });
});

describe("Dashboard — the themed date and price filters", () => {
  it("writes a chosen day to the URL as from=YYYY-MM-DD", async () => {
    const user = userEvent.setup();
    renderDashboard();

    await screen.findByRole("heading", { name: "Neon Nights: Synthwave Live" });
    await user.click(screen.getByRole("button", { name: "From date" }));
    await user.click(screen.getByRole("button", { name: "15" }));

    await waitFor(() => expect(currentLocation()).toMatch(/^\/\?from=\d{4}-\d{2}-15$/));
    const from = new URLSearchParams(currentLocation().split("?")[1]).get("from");
    expect(from).not.toBeNull();
    await waitFor(() =>
      expect(listMock).toHaveBeenLastCalledWith(expect.objectContaining({ from })),
    );
    expect(screen.getByRole("button", { name: "From date" })).toHaveTextContent("From · 15");
  });

  it("writes the price band to the URL and keeps it on the chip", async () => {
    const user = userEvent.setup();
    renderDashboard();

    await screen.findByRole("heading", { name: "Neon Nights: Synthwave Live" });

    const trigger = screen.getByRole("button", { name: "Price" });
    expect(trigger).toHaveTextContent("Any price");

    await user.click(trigger);
    await user.click(screen.getByRole("option", { name: "Under ₹1,000" }));

    await waitFor(() => expect(currentLocation()).toBe("/?maxPrice=100000"));
    await waitFor(() =>
      expect(listMock).toHaveBeenLastCalledWith(expect.objectContaining({ maxPrice: 100000 })),
    );
    expect(screen.getByRole("button", { name: "Price" })).toHaveTextContent("Under ₹1,000");
  });
});

describe("Dashboard — pagination (D28)", () => {
  it("shows the current window and pages forward through the URL", async () => {
    const user = userEvent.setup();
    listMock.mockResolvedValue(makePage([makeEvent()], { page: 1, pageSize: 12, total: 30 }));

    renderDashboard();

    expect(await screen.findByText("Showing 1–12 of 30 events")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Prev" })).toBeDisabled();

    await user.click(screen.getByRole("button", { name: "Next" }));

    await waitFor(() => expect(currentLocation()).toBe("/?page=2"));
    await waitFor(() =>
      expect(listMock).toHaveBeenLastCalledWith(expect.objectContaining({ page: 2 })),
    );
  });

  it("changes pageSize without dropping the filters and starts a new window at page 1", async () => {
    const user = userEvent.setup();
    listMock.mockImplementation(async (applied) =>
      makePage([makeEvent()], {
        page: applied.page ?? 1,
        pageSize: applied.pageSize ?? 12,
        total: 30,
      }),
    );

    renderDashboard("/?q=neon&page=2&pageSize=24");

    expect(await screen.findByText("Showing 25–30 of 30 events")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Next" })).toBeDisabled();

    // The page-size control is a themed listbox now, not a native select.
    await user.click(screen.getByRole("button", { name: "Page size" }));
    await user.click(screen.getByRole("option", { name: "48" }));

    await waitFor(() => expect(currentLocation()).toBe("/?q=neon&pageSize=48"));
    await waitFor(() =>
      expect(listMock).toHaveBeenLastCalledWith(
        expect.objectContaining({ q: "neon", page: 1, pageSize: 48 }),
      ),
    );
  });

  it("says one event, not one events, when the catalogue holds exactly one", async () => {
    listMock.mockResolvedValue(makePage([makeEvent()]));

    renderDashboard();

    expect(await screen.findByText("Showing 1–1 of 1 event")).toBeInTheDocument();
  });

  it("hides the pagination bar when there is nothing to page", async () => {
    listMock.mockResolvedValue(makePage([]));

    renderDashboard("/?q=ghost");

    expect(await screen.findByText("No events match those filters.")).toBeInTheDocument();
    expect(screen.queryByText(/^Showing /)).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Next" })).not.toBeInTheDocument();
  });
});
