import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes, useLocation } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { formatINR, formatIST } from "../../lib/format";
import type { BookingWithEvent, Page, PageMeta } from "../../api/types";
import { bookingsApi } from "../../api/bookings";
import { BookingsPage } from "../../routes/BookingsPage";

/**
 * Stubs only — `bookingsApi` is replaced before the page is imported, so no
 * test can reach the Worker even if a fetch returns. `restoreMocks` is on in
 * vitest.config, so every test arms its own answer.
 */
vi.mock("../../api/bookings", () => ({
  bookingsApi: { mine: vi.fn(), cancel: vi.fn() },
}));

const mine = vi.mocked(bookingsApi.mine);
const cancel = vi.mocked(bookingsApi.cancel);

/** A far-future instant keeps `isStarted` false; a 2020 instant keeps it true. */
const FUTURE = "2099-02-14T13:30:00.000Z";
const PAST = "2020-02-14T13:30:00.000Z";

function makeBooking(overrides: Partial<BookingWithEvent> = {}): BookingWithEvent {
  return {
    id: "bkg_upcoming",
    eventId: "evt_neon",
    eventCode: "GP-NEON",
    userId: "usr_customer",
    tickets: 2,
    totalPaise: 299_800,
    status: "confirmed",
    bookedAt: "2026-12-12T08:00:00.000Z",
    cancelledAt: null,
    event: {
      code: "GP-NEON",
      name: "Neon Nights: Synthwave Live",
      venue: "Jawahar Kala Kendra",
      startsAt: FUTURE,
      imageUrl: null,
    },
    ...overrides,
  };
}

function pageOf(data: BookingWithEvent[], meta: Partial<PageMeta> = {}): Page<BookingWithEvent> {
  return { data, meta: { page: 1, pageSize: 12, total: data.length, ...meta } };
}

function LocationProbe() {
  const location = useLocation();
  return <p>location {`${location.pathname}${location.search}`}</p>;
}

/** Fresh client per test: `retry: false` keeps an error state an error state. */
function renderPage(entry = "/bookings") {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });

  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[entry]}>
        <Routes>
          <Route path="/bookings" element={<BookingsPage />} />
        </Routes>
        <LocationProbe />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  mine.mockReset();
  cancel.mockReset();
});

describe("BookingsPage — §7.3, one row per booking", () => {
  it("shows the event name, its code, the IST start, tickets, total and status", async () => {
    mine.mockResolvedValue(pageOf([makeBooking()]));

    renderPage();

    expect(await screen.findByText("Neon Nights: Synthwave Live")).toBeInTheDocument();
    expect(screen.getByText("GP-NEON")).toBeInTheDocument();
    expect(screen.getByText(formatIST(FUTURE))).toBeInTheDocument();
    expect(screen.getByText("Jawahar Kala Kendra")).toBeInTheDocument();
    expect(screen.getByText("2 tickets")).toBeInTheDocument();
    expect(screen.getByText(formatINR(299_800))).toBeInTheDocument();
    expect(screen.getByText("Confirmed")).toBeInTheDocument();
  });

  it("says `1 ticket` for a single seat", async () => {
    mine.mockResolvedValue(
      pageOf([makeBooking({ id: "bkg_single", tickets: 1, totalPaise: 149_900 })]),
    );

    renderPage();

    expect(await screen.findByText("1 ticket")).toBeInTheDocument();
    expect(screen.queryByText("1 tickets")).not.toBeInTheDocument();
  });
});

describe("BookingsPage — §7.3, Cancel only when the booking is still cancelable", () => {
  it("offers Cancel on an upcoming confirmed booking and says how soon it starts", async () => {
    const soon = new Date(Date.now() + 2.5 * 86_400_000).toISOString();
    mine.mockResolvedValue(
      pageOf([makeBooking({ event: { ...makeBooking().event, startsAt: soon } })]),
    );

    renderPage();

    expect(await screen.findByRole("button", { name: "Cancel" })).toBeEnabled();
    expect(screen.getByText("Starts in 3 days")).toBeInTheDocument();
  });

  it("says when a booking was cancelled and offers no Cancel", async () => {
    mine.mockResolvedValue(
      pageOf([
        makeBooking({
          id: "bkg_cancelled",
          status: "cancelled",
          cancelledAt: "2026-12-12T06:30:00.000Z",
        }),
      ]),
    );

    renderPage();

    expect(await screen.findByText("Cancelled on 12 Dec")).toBeInTheDocument();
    expect(screen.getByText("Cancelled")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Cancel" })).not.toBeInTheDocument();
  });

  it("refuses a confirmed booking whose event has started", async () => {
    mine.mockResolvedValue(pageOf([makeBooking({ event: { ...makeBooking().event, startsAt: PAST } })]));

    renderPage();

    expect(await screen.findByText("Event has started")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Cancel" })).not.toBeInTheDocument();
  });

  it("survives an event the API no longer includes, with cancel disabled", async () => {
    mine.mockResolvedValue(
      pageOf([
        makeBooking({
          id: "bkg_orphan",
          event: undefined as unknown as BookingWithEvent["event"],
        }),
      ]),
    );

    renderPage();

    expect(await screen.findByText("This event was removed.")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Cancel" })).not.toBeInTheDocument();
  });
});
