import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes, useLocation } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError } from "../../api/client";
import { formatINR, formatIST, formatShortDate } from "../../lib/format";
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

/** `7:00 PM` — the clock half of `formatIST`, which the chip repeats. */
function clockOf(iso: string): string {
  return formatIST(iso).split(" · ")[1] ?? "";
}

/**
 * The chip's accessible name, built the way the contract states it:
 * `name, 14 Feb, 7:00 PM, confirmed`. The test composes it from the public
 * formatters instead of importing the page's own helper, so a regression in
 * the name is visible here.
 */
function chipName(booking: BookingWithEvent): string {
  const startsAt = booking.event.startsAt;
  return `${booking.event.name}, ${formatShortDate(startsAt)}, ${clockOf(startsAt)}, ${booking.status}`;
}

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
      category: "concert",
      startsAt: FUTURE,
      imageUrl: null,
    },
    ...overrides,
  };
}

/** A booking whose event sits at `startsAt`, with the codes aligned. */
function bookingIn(
  id: string,
  code: string,
  name: string,
  startsAt: string,
  overrides: Partial<BookingWithEvent> = {},
): BookingWithEvent {
  return makeBooking({
    id,
    eventId: `evt_${id}`,
    eventCode: code,
    event: { ...makeBooking().event, code, name, startsAt },
    ...overrides,
  });
}

function pageOf(data: BookingWithEvent[], meta: Partial<PageMeta> = {}): Page<BookingWithEvent> {
  return { data, meta: { page: 1, pageSize: 12, total: data.length, ...meta } };
}

/** The side panel is one labelled complementary landmark. */
function panel(): HTMLElement {
  return screen.getByRole("complementary", { name: "Booking details" });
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

describe("BookingsPage — §7.3, one chip per booking and the selected panel", () => {
  it("puts the chip on the event's IST day and repeats the booking in the panel", async () => {
    const booking = makeBooking({ id: "3f8a8f85-1b2c-4d5e-8f90-123456789abc" });
    mine.mockResolvedValue(pageOf([booking]));

    renderPage();

    const chip = await screen.findByRole("button", { name: chipName(booking) });
    // The accent is the event's own category, straight off the wire.
    expect(chip).toHaveAttribute("data-cat", "concert");
    // The first booking of the shown month is selected, so the chip reads pressed.
    expect(chip).toHaveAttribute("aria-pressed", "true");

    const side = panel();
    // Two codes, labelled for what they are: the event's ticket code is shared
    // by every booker; the booking's own reference comes from its id.
    expect(within(side).getByText("Event code")).toBeInTheDocument();
    expect(within(side).getByText("GP-NEON")).toBeInTheDocument();
    expect(within(side).getByText("Booking")).toBeInTheDocument();
    const reference = within(side).getByText("#3F8A8F85");
    expect(reference).toHaveAttribute("title", "Booking reference");
    expect(within(side).getByText("Jawahar Kala Kendra")).toBeInTheDocument();
    expect(within(side).getByText("2 tickets")).toBeInTheDocument();
    expect(within(side).getByText(formatINR(299_800))).toBeInTheDocument();
    expect(within(side).getByText("Confirmed")).toBeInTheDocument();
    expect(within(side).getByText("7:00 PM")).toBeInTheDocument();
    expect(within(side).getByRole("link", { name: "View event" })).toHaveAttribute(
      "href",
      "/events/evt_neon",
    );
  });

  it("says `1 ticket` for a single seat", async () => {
    mine.mockResolvedValue(
      pageOf([makeBooking({ id: "bkg_single", tickets: 1, totalPaise: 149_900 })]),
    );

    renderPage();

    const side = await screen.findByRole("complementary", { name: "Booking details" });
    expect(within(side).getByText("1 ticket")).toBeInTheDocument();
    expect(within(side).queryByText("1 tickets")).not.toBeInTheDocument();
  });
});

describe("BookingsPage — the month grid", () => {
  it("opens on the earliest booking's month, Monday-first, with out-of-month days muted", async () => {
    // 14 Feb 2099 is the only booking; February 2099 starts on a Sunday, so a
    // Monday-first grid opens with six January days and closes with 1 March.
    mine.mockResolvedValue(pageOf([makeBooking()]));

    renderPage();

    expect(await screen.findByText("February 2099")).toBeInTheDocument();
    expect(screen.getByTestId("calendar-weekdays").textContent).toBe(
      "MonTueWedThuFriSatSun",
    );

    const cells = screen.getAllByTestId("calendar-cell");
    expect(cells).toHaveLength(35);
    expect(cells[0]).toHaveAttribute("data-day", "2099-01-26");
    expect(cells[0]).toHaveClass("cal-cell-out");
    expect(cells[6]).toHaveAttribute("data-day", "2099-02-01");
    expect(cells[6]).not.toHaveClass("cal-cell-out");

    const last = cells[cells.length - 1];
    expect(last).toBeDefined();
    expect(last).toHaveAttribute("data-day", "2099-03-01");
    expect(last).toHaveClass("cal-cell-out");
  });

  it("colours the chip from the event's category, not from its code", async () => {
    // The code hashes to "theatre" under the old stand-in; the event is sports.
    const derby = makeBooking({
      id: "bkg_derby",
      eventId: "evt_derby",
      eventCode: "GP-RAJASTHAN-DERBY",
      event: {
        code: "GP-RAJASTHAN-DERBY",
        name: "Rajasthan Derby",
        venue: "Sawai Mansingh Stadium",
        category: "sports",
        startsAt: "2099-02-20T10:30:00.000Z",
        imageUrl: null,
      },
    });
    mine.mockResolvedValue(pageOf([derby]));

    renderPage();

    const chip = await screen.findByRole("button", { name: chipName(derby) });
    expect(chip).toHaveAttribute("data-cat", "sports");
  });

  it("legends only the categories the shown month actually has", async () => {
    const concert = makeBooking();
    const derby = makeBooking({
      id: "bkg_derby",
      eventId: "evt_derby",
      eventCode: "GP-RAJASTHAN-DERBY",
      event: {
        code: "GP-RAJASTHAN-DERBY",
        name: "Rajasthan Derby",
        venue: "Sawai Mansingh Stadium",
        category: "sports",
        startsAt: "2099-02-20T10:30:00.000Z",
        imageUrl: null,
      },
    });
    mine.mockResolvedValue(pageOf([concert, derby]));

    renderPage();

    const legend = await screen.findByTestId("calendar-legend");
    expect(within(legend).getByText("Concert")).toBeInTheDocument();
    expect(within(legend).getByText("Sports")).toBeInTheDocument();
    expect(within(legend).queryByText("Theatre")).not.toBeInTheDocument();
    expect(within(legend).queryByText("Conference")).not.toBeInTheDocument();
  });

  it("caps a busy day at two chips and counts the rest", async () => {
    // The owner's real day: one confirmed and two cancelled Neon Nights on 14 Feb.
    const first = bookingIn(
      "bkg_one",
      "GP-NEON-NIGHTS",
      "Neon Nights: Synthwave Live",
      "2027-02-14T04:30:00.000Z",
    );
    const second = bookingIn(
      "bkg_two",
      "GP-NEON-NIGHTS",
      "Neon Nights: Synthwave Live",
      "2027-02-14T10:30:00.000Z",
      { status: "cancelled", cancelledAt: "2026-12-12T06:30:00.000Z" },
    );
    const third = bookingIn(
      "bkg_three",
      "GP-NEON-NIGHTS",
      "Neon Nights: Synthwave Live",
      "2027-02-14T13:30:00.000Z",
      { status: "cancelled", cancelledAt: "2026-12-12T07:30:00.000Z" },
    );
    mine.mockResolvedValue(pageOf([first, second, third]));

    renderPage();

    expect(await screen.findByRole("button", { name: chipName(first) })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: chipName(second) })).toHaveClass(
      "cal-chip-cancelled",
    );
    // The third chip is not drawn; its count is, with the day spelled out.
    expect(screen.queryByRole("button", { name: chipName(third) })).not.toBeInTheDocument();
    const more = screen.getByRole("button", { name: "1 more booking on 14 February" });
    expect(more).toHaveTextContent("+1 more");
  });

  it("opens the hidden bookings in List mode from the +N more control", async () => {
    const user = userEvent.setup();
    const bookings = [
      bookingIn("bkg_a", "GP-NEON-NIGHTS", "Neon Nights: Synthwave Live", "2027-02-14T04:30:00.000Z"),
      bookingIn("bkg_b", "GP-NEON-NIGHTS", "Neon Nights: Synthwave Live", "2027-02-14T07:30:00.000Z"),
      bookingIn("bkg_c", "GP-NEON-NIGHTS", "Neon Nights: Synthwave Live", "2027-02-14T10:30:00.000Z"),
      bookingIn("bkg_d", "GP-NEON-NIGHTS", "Neon Nights: Synthwave Live", "2027-02-14T13:30:00.000Z"),
    ];
    mine.mockResolvedValue(pageOf(bookings));

    renderPage();

    const more = await screen.findByRole("button", {
      name: "2 more bookings on 14 February",
    });
    expect(more).toHaveTextContent("+2 more");

    // Keyboard reachable: focus it and press Enter, not a pointer click.
    more.focus();
    expect(more).toHaveFocus();
    await user.keyboard("{Enter}");

    expect(screen.getByRole("button", { name: "List" })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getAllByTestId("booking-row")).toHaveLength(4);
  });

  it("rings today's cell", async () => {
    const now = new Date().toISOString();
    const today = bookingIn("bkg_today", "GP-TODAY", "Today Show", now, {
      status: "cancelled",
      cancelledAt: "2026-12-12T06:30:00.000Z",
    });
    mine.mockResolvedValue(pageOf([today]));

    renderPage();

    const chip = await screen.findByRole("button", { name: chipName(today) });
    expect(chip.closest('[data-testid="calendar-cell"]')).toHaveClass("cal-cell-today");
  });

  it("dashes a cancelled chip and strikes its title through", async () => {
    const cancelled = makeBooking({
      status: "cancelled",
      cancelledAt: "2026-12-12T06:30:00.000Z",
    });
    mine.mockResolvedValue(pageOf([cancelled]));

    renderPage();

    const chip = await screen.findByRole("button", { name: chipName(cancelled) });
    expect(chip).toHaveClass("cal-chip-cancelled");
    expect(chip).not.toHaveClass("cal-chip-on");
  });

  it("moves months with Previous/Next month without asking the API again", async () => {
    const user = userEvent.setup();
    const march = bookingIn("bkg_march", "GP-MARCH", "March Show", "2027-03-02T04:30:00.000Z");
    const april = bookingIn("bkg_april", "GP-APRIL", "April Show", "2027-04-10T04:30:00.000Z");
    mine.mockResolvedValue(pageOf([march, april]));

    renderPage();

    expect(await screen.findByText("March 2027")).toBeInTheDocument();
    expect(await screen.findByRole("button", { name: chipName(march) })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: chipName(april) })).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Next month" }));

    expect(screen.getByText("April 2027")).toBeInTheDocument();
    expect(await screen.findByRole("button", { name: chipName(april) })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: chipName(march) })).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Previous month" }));
    expect(screen.getByText("March 2027")).toBeInTheDocument();
    expect(await screen.findByRole("button", { name: chipName(march) })).toBeInTheDocument();

    // A month switch changes what is displayed; the page it fetched does not change.
    expect(mine).toHaveBeenCalledTimes(1);
  });

  it("selects the earliest booking of the shown month and follows a clicked chip", async () => {
    const user = userEvent.setup();
    const later = bookingIn("bkg_later", "GP-LATER", "Later Show", "2027-03-27T14:00:00.000Z");
    const earlier = bookingIn("bkg_earlier", "GP-EARLIER", "Earlier Show", "2027-03-02T04:30:00.000Z");
    // The API hands bookings back newest-booked first, so order is not the month's order.
    mine.mockResolvedValue(pageOf([later, earlier]));

    renderPage();

    const side = await screen.findByRole("complementary", { name: "Booking details" });
    expect(within(side).getByText("GP-EARLIER")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: chipName(later) }));

    expect(within(side).getByText("GP-LATER")).toBeInTheDocument();
    expect(within(side).queryByText("GP-EARLIER")).not.toBeInTheDocument();
  });

  it("shows the soonest confirmed booking after today under Next up", async () => {
    const past = bookingIn("past", "GP-PAST", "Past Show", PAST);
    const cancelled = bookingIn("cancelled", "GP-CANCELLED", "Cancelled Show", "2099-01-10T13:30:00.000Z", {
      status: "cancelled",
      cancelledAt: "2026-12-12T06:30:00.000Z",
    });
    const soon = bookingIn("soon", "GP-SOON", "Soon Show", "2099-02-14T13:30:00.000Z");
    const later = bookingIn("later", "GP-LATER", "Later Show", "2099-03-14T13:30:00.000Z");
    mine.mockResolvedValue(pageOf([past, cancelled, soon, later]));

    renderPage();

    const side = await screen.findByRole("complementary", { name: "Booking details" });
    const nextUp = within(side).getByRole("link", { name: /Soon Show/ });
    expect(nextUp).toHaveAttribute("href", "/events/evt_soon");
    expect(within(side).queryByRole("link", { name: /Later Show/ })).not.toBeInTheDocument();
    expect(within(side).queryByRole("link", { name: /Cancelled Show/ })).not.toBeInTheDocument();
    expect(within(side).queryByRole("link", { name: /Past Show/ })).not.toBeInTheDocument();
  });
});

describe("BookingsPage — Calendar/List and the status filter", () => {
  it("switches to the list of rows and back to the calendar", async () => {
    const user = userEvent.setup();
    mine.mockResolvedValue(pageOf([makeBooking()]));

    renderPage();

    await screen.findByRole("button", { name: chipName(makeBooking()) });
    expect(screen.getByRole("button", { name: "Calendar" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(screen.queryByTestId("booking-row")).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "List" }));

    expect(screen.getByRole("button", { name: "List" })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("button", { name: "Calendar" })).toHaveAttribute(
      "aria-pressed",
      "false",
    );
    expect(screen.getAllByTestId("booking-row")).toHaveLength(1);
    expect(screen.queryByRole("button", { name: "Next month" })).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Calendar" }));

    expect(screen.queryAllByTestId("booking-row")).toHaveLength(0);
    expect(screen.getByRole("button", { name: chipName(makeBooking()) })).toBeInTheDocument();
  });

  it("filters chips and rows by status without asking the API again", async () => {
    const user = userEvent.setup();
    const confirmed = bookingIn("bkg_ok", "GP-OK", "Confirmed Show", "2099-02-14T13:30:00.000Z");
    const cancelled = bookingIn("bkg_no", "GP-NO", "Cancelled Show", "2099-02-20T13:30:00.000Z", {
      status: "cancelled",
      cancelledAt: "2026-12-12T06:30:00.000Z",
    });
    mine.mockResolvedValue(pageOf([confirmed, cancelled]));

    renderPage();

    const status = await screen.findByRole("button", { name: "Status" });
    expect(status).toHaveTextContent("All bookings");
    await screen.findByRole("button", { name: chipName(confirmed) });
    expect(screen.getByRole("button", { name: chipName(cancelled) })).toBeInTheDocument();

    async function choose(label: string): Promise<void> {
      await user.click(screen.getByRole("button", { name: "Status" }));
      expect(screen.getByRole("listbox", { name: "Status" })).toBeInTheDocument();
      await user.click(screen.getByRole("option", { name: label }));
      expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
    }

    await choose("Confirmed");

    expect(screen.queryByRole("button", { name: chipName(cancelled) })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: chipName(confirmed) })).toBeInTheDocument();
    // The filter narrows the month, it does not move it.
    expect(screen.getByText("February 2099")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Status" })).toHaveTextContent("Confirmed");

    await choose("Cancelled");

    expect(screen.queryByRole("button", { name: chipName(confirmed) })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: chipName(cancelled) })).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "List" }));
    expect(screen.getAllByTestId("booking-row")).toHaveLength(1);

    await choose("All bookings");
    expect(screen.getAllByTestId("booking-row")).toHaveLength(2);
    expect(mine).toHaveBeenCalledTimes(1);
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
    expect(within(panel()).getByText("Starts in 3 days")).toBeInTheDocument();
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
    expect(within(panel()).getByText("Cancelled")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Cancel" })).not.toBeInTheDocument();
  });

  it("refuses a confirmed booking whose event has started", async () => {
    mine.mockResolvedValue(
      pageOf([makeBooking({ event: { ...makeBooking().event, startsAt: PAST } })]),
    );

    renderPage();

    expect(await screen.findByText("Event has started")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Cancel" })).not.toBeInTheDocument();
  });

  it("lists an event the API no longer includes, with cancel disabled", async () => {
    const user = userEvent.setup();
    mine.mockResolvedValue(
      pageOf([
        makeBooking({
          id: "bkg_orphan",
          event: undefined as unknown as BookingWithEvent["event"],
        }),
      ]),
    );

    renderPage();
    await user.click(await screen.findByRole("button", { name: "List" }));

    expect(await screen.findByText("This event was removed.")).toBeInTheDocument();
    expect(screen.getByTestId("booking-row")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Cancel" })).not.toBeInTheDocument();
  });
});

describe("BookingsPage — §5.8/§7.3, cancelling a booking", () => {
  it("asks first, then cancels the selected booking and refetches", async () => {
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

    // Opening the confirmation has cancelled nothing.
    expect(cancel).not.toHaveBeenCalled();
    const dialog = screen.getByRole("dialog", { name: "Cancel this booking?" });
    expect(within(dialog).getByText("Neon Nights: Synthwave Live")).toBeInTheDocument();
    expect(within(dialog).getByText(`2 tickets · ${formatINR(299_800)}`)).toBeInTheDocument();
    const keep = within(dialog).getByRole("button", { name: "Keep booking" });
    expect(keep).toHaveFocus();

    await user.click(within(dialog).getByRole("button", { name: "Cancel booking" }));

    expect(cancel).toHaveBeenCalledWith("bkg_upcoming");
    expect(within(dialog).getByRole("button", { name: "Cancel booking" })).toBeDisabled();
    expect(keep).toBeDisabled();
    // The dialog reports the outcome; it does not vanish mid-request.
    expect(screen.getByRole("dialog", { name: "Cancel this booking?" })).toBeInTheDocument();

    resolveCancel(makeBooking({ status: "cancelled", cancelledAt: "2026-12-12T06:30:00.000Z" }));

    expect(await screen.findByText("Cancelled on 12 Dec")).toBeInTheDocument();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(mine).toHaveBeenCalledTimes(2);
    // A cancel restores seats; the organizer console's counters must not lag.
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ["my-events"] });
  });

  it("closes on Keep booking without cancelling, and returns focus to the opener", async () => {
    const user = userEvent.setup();
    mine.mockResolvedValue(pageOf([makeBooking()]));

    renderPage();
    const opener = await screen.findByRole("button", { name: "Cancel" });
    await user.click(opener);

    const dialog = screen.getByRole("dialog", { name: "Cancel this booking?" });
    await user.click(within(dialog).getByRole("button", { name: "Keep booking" }));

    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(cancel).not.toHaveBeenCalled();
    expect(opener).toHaveFocus();
    // The event also appears in Next up, so name the panel's heading precisely.
    expect(
      within(panel()).getByRole("heading", { name: "Neon Nights: Synthwave Live" }),
    ).toBeInTheDocument();
  });

  it("closes on Escape, on Close and on the backdrop without cancelling", async () => {
    const user = userEvent.setup();
    mine.mockResolvedValue(pageOf([makeBooking()]));

    renderPage();
    await screen.findByRole("button", { name: chipName(makeBooking()) });

    await user.click(screen.getByRole("button", { name: "Cancel" }));
    expect(screen.getByRole("dialog", { name: "Cancel this booking?" })).toBeInTheDocument();
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Cancel" }));
    const closedByButton = screen.getByRole("dialog", { name: "Cancel this booking?" });
    await user.click(within(closedByButton).getByRole("button", { name: "Close" }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Cancel" }));
    const closedByBackdrop = screen.getByRole("dialog", { name: "Cancel this booking?" });
    const backdrop = closedByBackdrop.parentElement;
    expect(backdrop).not.toBeNull();
    await user.click(backdrop as HTMLElement);
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();

    expect(cancel).not.toHaveBeenCalled();
  });

  it("opens the same confirmation from a row in list view and cancels that booking", async () => {
    const user = userEvent.setup();
    cancel.mockResolvedValue(
      makeBooking({ status: "cancelled", cancelledAt: "2026-12-12T06:30:00.000Z" }),
    );
    mine.mockResolvedValue(pageOf([makeBooking()]));

    renderPage();
    await screen.findByRole("button", { name: chipName(makeBooking()) });
    await user.click(screen.getByRole("button", { name: "List" }));

    const row = screen.getByTestId("booking-row");
    await user.click(within(row).getByRole("button", { name: "Cancel" }));
    expect(cancel).not.toHaveBeenCalled();

    const dialog = await screen.findByRole("dialog", { name: "Cancel this booking?" });
    await user.click(within(dialog).getByRole("button", { name: "Cancel booking" }));

    expect(cancel).toHaveBeenCalledWith("bkg_upcoming");
  });

  it("keeps the dialog open and says the booking can no longer be cancelled", async () => {
    const user = userEvent.setup();
    cancel.mockRejectedValue(
      new ApiError(409, "NOT_CANCELLABLE", "booking 3f2a is already cancelled"),
    );
    mine.mockResolvedValue(pageOf([makeBooking()]));

    renderPage();
    await user.click(await screen.findByRole("button", { name: "Cancel" }));

    const dialog = screen.getByRole("dialog", { name: "Cancel this booking?" });
    await user.click(within(dialog).getByRole("button", { name: "Cancel booking" }));

    expect(await within(dialog).findByRole("alert")).toHaveTextContent(
      "This booking can no longer be cancelled.",
    );
    expect(screen.getByRole("dialog", { name: "Cancel this booking?" })).toBeInTheDocument();
    expect(screen.queryByText("booking 3f2a is already cancelled")).not.toBeInTheDocument();
    await waitFor(() => expect(mine).toHaveBeenCalledTimes(2));
    // A failure unlocks the way out again.
    expect(screen.getByRole("button", { name: "Close" })).toBeEnabled();
  });

  it("never shows the server's message for an unexpected failure", async () => {
    const user = userEvent.setup();
    cancel.mockRejectedValue(
      new ApiError(500, "INTERNAL", "connect ECONNREFUSED postgres://user:secret@host/db"),
    );
    mine.mockResolvedValue(pageOf([makeBooking()]));

    renderPage();
    await user.click(await screen.findByRole("button", { name: "Cancel" }));

    const dialog = screen.getByRole("dialog", { name: "Cancel this booking?" });
    await user.click(within(dialog).getByRole("button", { name: "Cancel booking" }));

    expect(await within(dialog).findByRole("alert")).toHaveTextContent(
      "Something went wrong. Try again.",
    );
    expect(screen.queryByText(/ECONNREFUSED/)).not.toBeInTheDocument();
    expect(screen.getByRole("dialog", { name: "Cancel this booking?" })).toBeInTheDocument();
  });
});

describe("BookingsPage — §7.5, the states that are easy to forget", () => {
  it("shows a calendar-shaped skeleton while loading, and row skeletons in list view", async () => {
    const user = userEvent.setup();
    mine.mockReturnValue(new Promise(() => undefined));

    renderPage();

    const skeleton = await screen.findByTestId("booking-calendar-skeleton");
    expect(within(skeleton).getByTestId("calendar-weekdays").textContent).toBe(
      "MonTueWedThuFriSatSun",
    );
    expect(within(skeleton).getAllByTestId("calendar-skeleton-cell")).toHaveLength(35);
    expect(screen.queryByRole("status")).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "List" }));

    await waitFor(() => expect(screen.getAllByTestId("booking-skeleton")).toHaveLength(4));
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
  });

  it("says there are no bookings yet and links back to the events, in both views", async () => {
    const user = userEvent.setup();
    mine.mockResolvedValue(pageOf([]));

    renderPage();

    expect(await screen.findByText("No bookings yet.")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Browse events" })).toHaveAttribute("href", "/");

    await user.click(screen.getByRole("button", { name: "List" }));

    expect(screen.getByText("No bookings yet.")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Browse events" })).toBeInTheDocument();
    expect(screen.queryByTestId("booking-row")).not.toBeInTheDocument();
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

    expect(await screen.findByRole("button", { name: chipName(makeBooking()) })).toBeInTheDocument();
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

    expect(await screen.findByText("GP-NEON")).toBeInTheDocument();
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

    expect(await screen.findByText("GP-NEON")).toBeInTheDocument();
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

    await user.click(screen.getByRole("button", { name: "Bookings per page" }));
    await user.click(await screen.findByRole("option", { name: "48" }));
    await waitFor(() => expect(mine).toHaveBeenLastCalledWith(1, 48));
    expect(screen.getByText("location /bookings?page=1&pageSize=48")).toBeInTheDocument();
  });

  it("hides the pagination bar when there are no bookings", async () => {
    mine.mockResolvedValue(pageOf([]));

    renderPage();

    expect(await screen.findByText("No bookings yet.")).toBeInTheDocument();
    expect(screen.queryByText(/Showing/)).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Bookings per page" }),
    ).not.toBeInTheDocument();
  });
});
