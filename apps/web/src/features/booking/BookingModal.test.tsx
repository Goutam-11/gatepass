import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router";
import { describe, expect, it, vi } from "vitest";
import { ApiError } from "../../api/client";
import type { BookingDto, EventDto } from "../../api/types";
import { formatINR, formatIST } from "../../lib/format";
import { BookingModal } from "./BookingModal";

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

type RenderOptions = {
  event?: EventDto;
  book?: (tickets: number) => Promise<BookingDto>;
};

/** Stubs only: the test seam replaces the gateway, so nothing touches fetch. */
function renderModal(options: RenderOptions = {}) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const onClose = vi.fn();
  const book = options.book ?? vi.fn(async (tickets: number) => makeBooking(tickets));

  const view = render(
    <QueryClientProvider client={client}>
      <MemoryRouter>
        <BookingModal event={options.event ?? makeEvent()} onClose={onClose} book={book} />
      </MemoryRouter>
    </QueryClientProvider>,
  );

  return { ...view, client, onClose, book };
}

describe("BookingModal — the dialog shell", () => {
  it("announces itself as a modal named after the event, with its IST start and venue", () => {
    renderModal();

    const dialog = screen.getByRole("dialog", { name: "Neon Nights: Synthwave Live" });
    expect(dialog).toHaveAttribute("aria-modal", "true");

    // The design pass sets the start as a <time> and the venue beside it, so the
    // spec asserts the two facts rather than one sentence assembled from both.
    const start = within(dialog).getByText(formatIST(FUTURE));
    expect(start).toHaveAttribute("dateTime", FUTURE);
    expect(within(dialog).getByText("Jawahar Kala Kendra")).toBeInTheDocument();
  });

  it("closes on the close button, on Escape, and on a backdrop press", async () => {
    const user = userEvent.setup();
    const { onClose } = renderModal();
    const dialog = screen.getByRole("dialog");

    await user.click(screen.getByRole("button", { name: "Close" }));
    expect(onClose).toHaveBeenCalledTimes(1);

    await user.keyboard("{Escape}");
    expect(onClose).toHaveBeenCalledTimes(2);

    await user.click(dialog.parentElement as HTMLElement);
    expect(onClose).toHaveBeenCalledTimes(3);
  });

  it("moves focus into the dialog when it opens", () => {
    renderModal();

    expect(screen.getByRole("dialog")).toContainElement(
      document.activeElement as HTMLElement,
    );
  });
});

describe("BookingModal — the ticket stepper", () => {
  it("starts at one ticket and never drops below it", async () => {
    const user = userEvent.setup();
    renderModal();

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
    renderModal({ event: makeEvent({ seatsAvailable: 3 }) });
    const increase = screen.getByRole("button", { name: "Increase tickets" });

    for (let click = 0; click < 5; click += 1) {
      await user.click(increase);
    }

    expect(screen.getByRole("status")).toHaveTextContent(/^3$/);
    expect(increase).toBeDisabled();
  });

  it("caps the count at ten when seats are plentiful", async () => {
    const user = userEvent.setup();
    renderModal({ event: makeEvent({ seatsAvailable: 50 }) });
    const increase = screen.getByRole("button", { name: "Increase tickets" });

    for (let click = 0; click < 12; click += 1) {
      await user.click(increase);
    }

    expect(screen.getByRole("status")).toHaveTextContent(/^10$/);
    expect(increase).toBeDisabled();
  });
});

describe("BookingModal — the paise total", () => {
  it("shows the price each and the seats left", () => {
    renderModal();

    expect(screen.getByText(`${formatINR(149_900)} each`)).toBeInTheDocument();
    expect(screen.getByText("37 seats left")).toBeInTheDocument();
  });

  it("totals the tickets live as the stepper moves", async () => {
    const user = userEvent.setup();
    renderModal();

    expect(screen.getByText(`Total ${formatINR(149_900)}`)).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Increase tickets" }));

    expect(screen.getByText(`Total ${formatINR(299_800)}`)).toBeInTheDocument();
  });
});

describe("BookingModal — confirming a booking", () => {
  it("books the chosen number of tickets through the test seam", async () => {
    const user = userEvent.setup();
    const book = vi.fn(async (tickets: number) => makeBooking(tickets));
    renderModal({ book });

    await user.click(screen.getByRole("button", { name: "Increase tickets" }));
    await user.click(screen.getByRole("button", { name: "Confirm booking" }));

    expect(book).toHaveBeenCalledWith(2);
    expect(
      await screen.findByText(
        "Booked. 2 tickets for Neon Nights: Synthwave Live.",
      ),
    ).toBeInTheDocument();
  });

  it("replaces the form with a bookings link and refetches both lists", async () => {
    const user = userEvent.setup();
    const { client } = renderModal();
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
    renderModal({ book: () => inFlight });

    const confirm = screen.getByRole("button", { name: "Confirm booking" });
    await user.click(confirm);
    expect(confirm).toBeDisabled();

    resolveBooking(makeBooking(1));
    expect(
      await screen.findByText("Booked. 1 tickets for Neon Nights: Synthwave Live."),
    ).toBeInTheDocument();
  });
});

describe("BookingModal — booking failures", () => {
  it("re-renders a stale 409 inline and keeps the form usable", async () => {
    const user = userEvent.setup();
    const book = vi.fn(async (_tickets: number): Promise<BookingDto> => {
      throw new ApiError(409, "EVENT_NOT_BOOKABLE", "This event is not bookable.");
    });
    renderModal({ event: makeEvent({ seatsAvailable: 2 }), book });

    await user.click(screen.getByRole("button", { name: "Confirm booking" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Only 2 seats left — adjust your tickets.",
    );
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Confirm booking" })).toBeEnabled();

    await user.click(screen.getByRole("button", { name: "Increase tickets" }));
    expect(screen.getByRole("status")).toHaveTextContent(/^2$/);
  });

  it("names the rate limit instead of echoing the server", async () => {
    const user = userEvent.setup();
    const book = vi.fn(async (_tickets: number): Promise<BookingDto> => {
      throw new ApiError(429, "RATE_LIMITED", "Too many requests");
    });
    renderModal({ book });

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
    renderModal({ book });

    await user.click(screen.getByRole("button", { name: "Confirm booking" }));

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("Something went wrong. Try again.");
    expect(alert.textContent).not.toContain("ECONNREFUSED");
  });
});

describe("BookingModal — when booking is closed", () => {
  it("says Sold out when no seats remain, even on a started event", () => {
    renderModal({ event: makeEvent({ seatsAvailable: 0, startsAt: PAST }) });

    expect(screen.getByRole("button", { name: "Sold out" })).toBeDisabled();
  });

  it("says Booking closed once the event has started", () => {
    renderModal({ event: makeEvent({ startsAt: PAST }) });

    expect(screen.getByRole("button", { name: "Booking closed" })).toBeDisabled();
  });

  it("keeps Confirm booking enabled while seats remain and the event is ahead", () => {
    renderModal();

    expect(screen.getByRole("button", { name: "Confirm booking" })).toBeEnabled();
  });
});
