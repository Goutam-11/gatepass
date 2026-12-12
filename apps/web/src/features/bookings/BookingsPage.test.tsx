import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes, useLocation } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError } from "../../api/client";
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

  const view = render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[entry]}>
        <Routes>
          <Route path="/bookings" element={<BookingsPage />} />
        </Routes>
        <LocationProbe />
      </MemoryRouter>
    </QueryClientProvider>,
  );

  return { client, ...view };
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

describe("BookingsPage — §5.8/§7.3, cancelling a booking", () => {
  it("cancels the clicked row, disables that button while pending and refetches", async () => {
    const user = userEvent.setup();
    let resolveCancel: (booking: BookingWithEvent) => void = () => undefined;
    cancel.mockReturnValue(
      new Promise<BookingWithEvent>((resolve) => {
        resolveCancel = resolve;
      }),
    );
    mine
      .mockResolvedValueOnce(pageOf([makeBooking()]))
      .mockResolvedValueOnce(
        pageOf([
          makeBooking({ status: "cancelled", cancelledAt: "2026-12-12T06:30:00.000Z" }),
        ]),
      );

    const { client } = renderPage();
    const invalidate = vi.spyOn(client, "invalidateQueries");

    await user.click(await screen.findByRole("button", { name: "Cancel" }));

    expect(cancel).toHaveBeenCalledWith("bkg_upcoming");
    expect(screen.getByRole("button", { name: "Cancel" })).toBeDisabled();

    resolveCancel(makeBooking({ status: "cancelled", cancelledAt: "2026-12-12T06:30:00.000Z" }));

    expect(await screen.findByText("Cancelled on 12 Dec")).toBeInTheDocument();
    expect(mine).toHaveBeenCalledTimes(2);
    // A cancel restores seats; the organizer console's counters must not lag.
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ["my-events"] });
  });

  it("says the booking can no longer be cancelled, in our words, and refetches", async () => {
    const user = userEvent.setup();
    cancel.mockRejectedValue(
      new ApiError(409, "NOT_CANCELLABLE", "booking 3f2a is already cancelled"),
    );
    mine.mockResolvedValue(pageOf([makeBooking()]));

    renderPage();

    await user.click(await screen.findByRole("button", { name: "Cancel" }));

    expect(
      await screen.findByText("This booking can no longer be cancelled."),
    ).toBeInTheDocument();
    expect(screen.queryByText("booking 3f2a is already cancelled")).not.toBeInTheDocument();
    await waitFor(() => expect(mine).toHaveBeenCalledTimes(2));
    expect(screen.getByText("Neon Nights: Synthwave Live")).toBeInTheDocument();
  });

  it("never shows the server's message for an unexpected failure", async () => {
    const user = userEvent.setup();
    cancel.mockRejectedValue(
      new ApiError(500, "INTERNAL", "connect ECONNREFUSED postgres://user:secret@host/db"),
    );
    mine.mockResolvedValue(pageOf([makeBooking()]));

    renderPage();

    await user.click(await screen.findByRole("button", { name: "Cancel" }));

    expect(await screen.findByText("Something went wrong. Try again.")).toBeInTheDocument();
    expect(screen.queryByText(/ECONNREFUSED/)).not.toBeInTheDocument();
    expect(screen.getByText("Neon Nights: Synthwave Live")).toBeInTheDocument();
  });
});

describe("BookingsPage — §7.5, the states that are easy to forget", () => {
  it("shows four skeleton rows while loading, not a spinner", async () => {
    mine.mockReturnValue(new Promise(() => undefined));

    renderPage();

    await waitFor(() =>
      expect(screen.getAllByTestId("booking-skeleton")).toHaveLength(4),
    );
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
  });

  it("says there are no bookings yet and links back to the events", async () => {
    mine.mockResolvedValue(pageOf([]));

    renderPage();

    expect(await screen.findByText("No bookings yet.")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Browse events" })).toHaveAttribute("href", "/");
  });

  it("reports a failed list with our copy and a Retry that refetches", async () => {
    const user = userEvent.setup();
    mine
      .mockRejectedValueOnce(new Error("connect ECONNREFUSED"))
      .mockResolvedValueOnce(pageOf([makeBooking()]));

    renderPage();

    expect(await screen.findByText("Something went wrong.")).toBeInTheDocument();
    expect(screen.queryByText(/ECONNREFUSED/)).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Retry" }));

    expect(await screen.findByText("Neon Nights: Synthwave Live")).toBeInTheDocument();
    expect(mine).toHaveBeenCalledTimes(2);
  });
});

describe("BookingsPage — D28/§7.6, page and pageSize live in the URL", () => {
  it("reads ?page=2&pageSize=24, asks the API for it and says what it is showing", async () => {
    // 48 bookings at 24 per page: page 2 is the last page, so Next must be off.
    mine.mockResolvedValue(pageOf([makeBooking()], { page: 2, pageSize: 24, total: 48 }));

    renderPage("/bookings?page=2&pageSize=24");

    expect(await screen.findByText("Showing 25–48 of 48 bookings")).toBeInTheDocument();
    expect(mine).toHaveBeenCalledWith(2, 24);
    expect(screen.getByRole("button", { name: "Prev" })).toBeEnabled();
    expect(screen.getByRole("button", { name: "Next" })).toBeDisabled();
  });

  it("clamps a nonsense page to 1 and a pageSize above 48 to 48", async () => {
    mine.mockResolvedValue(pageOf([makeBooking()]));

    renderPage("/bookings?page=0&pageSize=99");

    expect(await screen.findByText("Neon Nights: Synthwave Live")).toBeInTheDocument();
    expect(mine).toHaveBeenCalledWith(1, 48);
  });

  it("says one booking, not one bookings, when the list holds exactly one", async () => {
    mine.mockResolvedValue(pageOf([makeBooking()]));

    renderPage();

    expect(await screen.findByText("Showing 1–1 of 1 booking")).toBeInTheDocument();
  });

  it("treats unparseable numbers as the defaults", async () => {
    mine.mockResolvedValue(pageOf([makeBooking()]));

    renderPage("/bookings?page=abc&pageSize=xyz");

    expect(await screen.findByText("Neon Nights: Synthwave Live")).toBeInTheDocument();
    expect(mine).toHaveBeenCalledWith(1, 12);
  });

  it("pages with Prev/Next and returns to page 1 when the page size changes", async () => {
    const user = userEvent.setup();
    mine.mockImplementation(async (page: number, pageSize: number) =>
      pageOf([makeBooking()], { page, pageSize, total: 60 }),
    );

    renderPage("/bookings?page=2&pageSize=24");

    expect(await screen.findByText("Showing 25–48 of 60 bookings")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Next" }));
    await waitFor(() => expect(mine).toHaveBeenLastCalledWith(3, 24));
    expect(screen.getByText("location /bookings?page=3&pageSize=24")).toBeInTheDocument();
    expect(await screen.findByText("Showing 49–60 of 60 bookings")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Prev" }));
    await waitFor(() => expect(mine).toHaveBeenLastCalledWith(2, 24));

    await user.selectOptions(
      screen.getByRole("combobox", { name: "Bookings per page" }),
      "48",
    );
    await waitFor(() => expect(mine).toHaveBeenLastCalledWith(1, 48));
    expect(screen.getByText("location /bookings?page=1&pageSize=48")).toBeInTheDocument();
  });

  it("hides the pagination bar when there are no bookings", async () => {
    mine.mockResolvedValue(pageOf([]));

    renderPage();

    expect(await screen.findByText("No bookings yet.")).toBeInTheDocument();
    expect(screen.queryByText(/Showing/)).not.toBeInTheDocument();
    expect(
      screen.queryByRole("combobox", { name: "Bookings per page" }),
    ).not.toBeInTheDocument();
  });
});
