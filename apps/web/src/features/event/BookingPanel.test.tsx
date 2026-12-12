import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes, useLocation } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError } from "../../api/client";
import type { BookingDto, BookingWithEvent, EventDto, Page } from "../../api/types";
import { AuthProvider } from "../../auth/AuthContext";
import { writeSession } from "../../auth/session";
import { formatINR } from "../../lib/format";
import { BookingPanel } from "./BookingPanel";

/**
 * The panel reads the viewer's own bookings with the existing bookings call;
 * the mock keeps every spec off fetch and lets the existing-bookings states be
 * driven from the test.
 */
const { mineMock } = vi.hoisted(() => ({
  mineMock: vi.fn<(page: number, pageSize: number) => Promise<Page<BookingWithEvent>>>(),
}));

vi.mock("../../api/bookings", () => ({
  bookingsApi: { mine: mineMock, cancel: vi.fn() },
}));

/**
 * A far-future instant keeps `isStarted` false and a 2020 instant keeps it
 * true, so no assertion depends on the wall clock on the day CI runs.
 */
const FUTURE = "2099-02-14T13:30:00.000Z";
const PAST = "2020-02-14T13:30:00.000Z";

function makeEvent(overrides: Partial<EventDto> = {}): EventDto {
  return {
    id: "evt_neon",
    code: "GP-NEON",
    name: "Neon Nights: Synthwave Live",
    venue: "Jawahar Kala Kendra",
    city: "Jaipur",
    category: "concert",
    startsAt: FUTURE,
    pricePaise: 149_900,
    currency: "INR",
    imageUrl: null,
    seatsTotal: 240,
    seatsAvailable: 37,
    organizerId: "usr_organizer",
    createdAt: "2026-12-01T00:00:00.000Z",
    updatedAt: "2026-12-01T00:00:00.000Z",
    ...overrides,
  };
}

function makeBooking(tickets: number): BookingDto {
  return {
    id: "bkg_1",
    eventId: "evt_neon",
    eventCode: "GP-NEON",
    userId: "usr_customer",
    tickets,
    totalPaise: 149_900 * tickets,
    status: "confirmed",
    bookedAt: "2026-12-12T08:00:00.000Z",
    cancelledAt: null,
  };
}

function makeExisting(overrides: Partial<BookingWithEvent> = {}): BookingWithEvent {
  return {
    ...makeBooking(overrides.tickets ?? 2),
    ...overrides,
    event: overrides.event ?? {
      code: "GP-NEON",
      name: "Neon Nights: Synthwave Live",
      venue: "Jawahar Kala Kendra",
      category: "concert",
      startsAt: FUTURE,
      imageUrl: null,
    },
  };
}

function makeBookingsPage(data: BookingWithEvent[]): Page<BookingWithEvent> {
  return { data, meta: { page: 1, pageSize: 48, total: data.length } };
}

function LocationProbe() {
  const location = useLocation();
  return <span data-testid="location">{`${location.pathname}${location.search}`}</span>;
}

type RenderOptions = {
  event?: EventDto;
  book?: (tickets: number) => Promise<BookingDto>;
  /** The panel is public; only Confirm needs a session. */
  signedIn?: boolean;
};

/**
 * The panel is the event page's booking rail, so it renders inside the real
 * AuthProvider on the real route. The test seam replaces the gateway write;
 * nothing here touches fetch.
 */
function renderPanel(options: RenderOptions = {}) {
  if (options.signedIn !== false) {
    writeSession({
      token: "tok_test",
      user: { id: "usr_customer", email: "customer@example.com", role: "USER" },
    });
  }

  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const book = options.book ?? vi.fn(async (tickets: number) => makeBooking(tickets));

  const view = render(
    <QueryClientProvider client={client}>
      <AuthProvider>
        <MemoryRouter initialEntries={["/events/evt_neon"]}>
          <LocationProbe />
          <Routes>
            <Route
              path="/events/:id"
              element={<BookingPanel event={options.event ?? makeEvent()} book={book} />}
            />
            <Route path="/login" element={<div>login</div>} />
          </Routes>
        </MemoryRouter>
      </AuthProvider>
    </QueryClientProvider>,
  );

  return { ...view, client, book };
}

function currentLocation(): string {
  return screen.getByTestId("location").textContent ?? "";
}

beforeEach(() => {
  mineMock.mockReset();
  mineMock.mockResolvedValue(makeBookingsPage([]));
});

describe("BookingPanel — the visitor's existing bookings", () => {
  it("shows the confirmed count and a link, and still starts the stepper at one", async () => {
    const user = userEvent.setup();
    const book = vi.fn(async (tickets: number) => makeBooking(tickets));
    mineMock.mockResolvedValue(
      makeBookingsPage([makeExisting({ tickets: 2, totalPaise: 299_800 })]),
    );
    renderPanel({ book });

    expect(
      await screen.findByText("You already have 2 tickets for this event"),
    ).toBeInTheDocument();
    expect(screen.getByText(/₹2,998 paid/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "View in My bookings" })).toHaveAttribute(
      "href",
      "/bookings",
    );

    expect(screen.getByRole("status")).toHaveTextContent(/^1$/);
    expect(screen.getByRole("button", { name: "Increase tickets" })).toBeEnabled();

    await user.click(screen.getByRole("button", { name: "Confirm booking" }));
    expect(book).toHaveBeenCalledWith(1);
  });

  it("adds up more than one confirmed booking for the same event", async () => {
    mineMock.mockResolvedValue(
      makeBookingsPage([
        makeExisting({ id: "bkg_a", tickets: 2, totalPaise: 299_800 }),
        makeExisting({ id: "bkg_b", tickets: 1, totalPaise: 149_900 }),
      ]),
    );
    renderPanel();

    expect(
      await screen.findByText("You already have 3 tickets for this event"),
    ).toBeInTheDocument();
    expect(screen.getByText(/₹4,497 paid/)).toBeInTheDocument();
  });

  it("ignores cancelled bookings for this event", async () => {
    mineMock.mockResolvedValue(
      makeBookingsPage([
        makeExisting({ status: "cancelled", cancelledAt: "2026-12-12T09:00:00.000Z" }),
      ]),
    );
    renderPanel();

    await waitFor(() => expect(mineMock).toHaveBeenCalled());
    expect(screen.queryByText(/You already have/)).not.toBeInTheDocument();
    expect(
      screen.queryByRole("link", { name: "View in My bookings" }),
    ).not.toBeInTheDocument();
  });

  it("does not count a booking for another event", async () => {
    mineMock.mockResolvedValue(
      makeBookingsPage([makeExisting({ eventId: "evt_other", id: "bkg_other" })]),
    );
    renderPanel();

    await waitFor(() => expect(mineMock).toHaveBeenCalled());
    expect(screen.queryByText(/You already have/)).not.toBeInTheDocument();
  });

  it("renders the panel immediately and nothing while the read is in flight", () => {
    mineMock.mockReturnValue(new Promise<Page<BookingWithEvent>>(() => {}));
    renderPanel();

    expect(screen.getByRole("button", { name: "Confirm booking" })).toBeEnabled();
    expect(screen.getByRole("status")).toHaveTextContent(/^1$/);
    expect(screen.queryByText(/You already have/)).not.toBeInTheDocument();
  });

  it("hides the line when the bookings read fails", async () => {
    mineMock.mockRejectedValue(new Error("boom"));
    renderPanel();

    await waitFor(() => expect(mineMock).toHaveBeenCalled());
    expect(screen.queryByText(/You already have/)).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Confirm booking" })).toBeEnabled();
  });

  it("asks for nothing and shows nothing while signed out", () => {
    renderPanel({ signedIn: false });

    expect(mineMock).not.toHaveBeenCalled();
    expect(screen.queryByText(/You already have/)).not.toBeInTheDocument();
    expect(
      screen.queryByRole("link", { name: "View in My bookings" }),
    ).not.toBeInTheDocument();
  });
});

describe("BookingPanel — the ticket stepper", () => {
  it("starts at one ticket and never drops below it", async () => {
    const user = userEvent.setup();
    renderPanel();

    expect(screen.getByRole("status")).toHaveTextContent(/^1$/);
    expect(screen.getByRole("button", { name: "Decrease tickets" })).toBeDisabled();

    await user.click(screen.getByRole("button", { name: "Increase tickets" }));
    expect(screen.getByRole("status")).toHaveTextContent(/^2$/);

    const decrease = screen.getByRole("button", { name: "Decrease tickets" });
    await user.click(decrease);
    await user.click(decrease);
    expect(screen.getByRole("status")).toHaveTextContent(/^1$/);
    expect(decrease).toBeDisabled();
  });

  it("caps the count at the seats left when fewer than ten remain", async () => {
    const user = userEvent.setup();
    renderPanel({ event: makeEvent({ seatsAvailable: 3 }) });
    const increase = screen.getByRole("button", { name: "Increase tickets" });

    for (let click = 0; click < 5; click += 1) {
      await user.click(increase);
    }

    expect(screen.getByRole("status")).toHaveTextContent(/^3$/);
    expect(increase).toBeDisabled();
  });

  it("caps the count at ten when seats are plentiful", async () => {
    const user = userEvent.setup();
    renderPanel({ event: makeEvent({ seatsAvailable: 50 }) });
    const increase = screen.getByRole("button", { name: "Increase tickets" });

    for (let click = 0; click < 12; click += 1) {
      await user.click(increase);
    }

    expect(screen.getByRole("status")).toHaveTextContent(/^10$/);
    expect(increase).toBeDisabled();
  });
});

describe("BookingPanel — the paise total", () => {
  it("names the price each, the booking cap and the seats left", () => {
    renderPanel();

    expect(
      screen.getByText(`${formatINR(149_900)} each · up to 10 per booking`),
    ).toBeInTheDocument();
    expect(screen.getByText("37 of 240 seats left · all fees in")).toBeInTheDocument();
  });

  it("shows the ticket line, a zero booking fee and the total", () => {
    renderPanel();

    expect(screen.getByText(`1 × ${formatINR(149_900)}`)).toBeInTheDocument();
    expect(screen.getByText("Booking fee")).toBeInTheDocument();
    expect(screen.getByText(formatINR(0))).toBeInTheDocument();
    expect(screen.getByText("Total")).toBeInTheDocument();
    expect(screen.getByTestId("booking-total")).toHaveTextContent(formatINR(149_900));
  });

  it("totals the tickets live as the stepper moves", async () => {
    const user = userEvent.setup();
    renderPanel();

    await user.click(screen.getByRole("button", { name: "Increase tickets" }));

    expect(screen.getByText(`2 × ${formatINR(149_900)}`)).toBeInTheDocument();
    expect(screen.getByTestId("booking-total")).toHaveTextContent(formatINR(299_800));
  });
});

describe("BookingPanel — confirming a booking", () => {
  it("books the chosen number of tickets through the test seam", async () => {
    const user = userEvent.setup();
    const book = vi.fn(async (tickets: number) => makeBooking(tickets));
    renderPanel({ book });

    await user.click(screen.getByRole("button", { name: "Increase tickets" }));
    await user.click(screen.getByRole("button", { name: "Confirm booking" }));

    expect(book).toHaveBeenCalledWith(2);
    expect(
      await screen.findByText("Booked. 2 tickets for Neon Nights: Synthwave Live."),
    ).toBeInTheDocument();
  });

  it("replaces the form with a bookings link and refetches both lists", async () => {
    const user = userEvent.setup();
    const { client } = renderPanel();
    const invalidate = vi.spyOn(client, "invalidateQueries");

    await user.click(screen.getByRole("button", { name: "Confirm booking" }));

    const link = await screen.findByRole("link", { name: "View bookings" });
    expect(link).toHaveAttribute("href", "/bookings");
    expect(
      screen.queryByRole("button", { name: "Confirm booking" }),
    ).not.toBeInTheDocument();
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ["events"] });
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ["bookings"] });
    // The organizer console reads the same seat counters from ["my-events"].
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ["my-events"] });
  });

  it("disables the confirm button while the request is in flight", async () => {
    const user = userEvent.setup();
    let resolveBooking: (booking: BookingDto) => void = () => {};
    const inFlight = new Promise<BookingDto>((resolve) => {
      resolveBooking = resolve;
    });
    renderPanel({ book: () => inFlight });

    const confirm = screen.getByRole("button", { name: "Confirm booking" });
    await user.click(confirm);
    expect(confirm).toBeDisabled();

    resolveBooking(makeBooking(1));
    expect(
      await screen.findByText("Booked. 1 tickets for Neon Nights: Synthwave Live."),
    ).toBeInTheDocument();
  });
});

describe("BookingPanel — a signed-out visitor", () => {
  it("sends Confirm to login with the event as the return path and books nothing", async () => {
    const user = userEvent.setup();
    const { book } = renderPanel({ signedIn: false });

    await user.click(screen.getByRole("button", { name: "Confirm booking" }));

    expect(book).not.toHaveBeenCalled();
    // The query string is encoded once; the decoded form is the readable rule.
    expect(decodeURIComponent(currentLocation())).toBe("/login?returnTo=/events/evt_neon");
  });
});

describe("BookingPanel — booking failures", () => {
  it("re-renders a stale 409 inline and keeps the form usable", async () => {
    const user = userEvent.setup();
    const book = vi.fn(async (_tickets: number): Promise<BookingDto> => {
      throw new ApiError(409, "EVENT_NOT_BOOKABLE", "This event is not bookable.");
    });
    renderPanel({ event: makeEvent({ seatsAvailable: 2 }), book });

    await user.click(screen.getByRole("button", { name: "Confirm booking" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Only 2 seats left — adjust your tickets.",
    );
    expect(screen.getByRole("button", { name: "Confirm booking" })).toBeEnabled();

    await user.click(screen.getByRole("button", { name: "Increase tickets" }));
    expect(screen.getByRole("status")).toHaveTextContent(/^2$/);
  });

  it("names the rate limit instead of echoing the server", async () => {
    const user = userEvent.setup();
    const book = vi.fn(async (_tickets: number): Promise<BookingDto> => {
      throw new ApiError(429, "RATE_LIMITED", "Too many requests");
    });
    renderPanel({ book });

    await user.click(screen.getByRole("button", { name: "Confirm booking" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Too many booking attempts. Try again in a minute.",
    );
  });

  it("hides an unknown failure behind the generic message", async () => {
    const user = userEvent.setup();
    const book = vi.fn(async (_tickets: number): Promise<BookingDto> => {
      throw new ApiError(500, "INTERNAL", "connect ECONNREFUSED postgres://secret");
    });
    renderPanel({ book });

    await user.click(screen.getByRole("button", { name: "Confirm booking" }));

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("Something went wrong. Try again.");
    expect(alert.textContent).not.toContain("ECONNREFUSED");
  });
});

describe("BookingPanel — when booking is closed", () => {
  it("says Sold out when no seats remain, even on a started event", () => {
    renderPanel({ event: makeEvent({ seatsAvailable: 0, startsAt: PAST }) });

    expect(screen.getByRole("button", { name: "Sold out" })).toBeDisabled();
  });

  it("says Booking closed once the event has started", () => {
    renderPanel({ event: makeEvent({ startsAt: PAST }) });

    expect(screen.getByRole("button", { name: "Booking closed" })).toBeDisabled();
  });

  it("keeps Confirm booking enabled while seats remain and the event is ahead", () => {
    renderPanel();

    expect(screen.getByRole("button", { name: "Confirm booking" })).toBeEnabled();
  });
});
