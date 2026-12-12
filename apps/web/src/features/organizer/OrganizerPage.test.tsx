import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError } from "../../api/client";
import { authApi, eventsApi } from "../../api/gateway";
import type { AuthResponse, EventDto, Page, Role } from "../../api/types";
import { AuthProvider } from "../../auth/AuthContext";
import { todayMonth } from "../../features/bookings/calendar";
import { formatINR, formatIST } from "../../lib/format";
import { OrganizerPage } from "../../routes/OrganizerPage";

/**
 * Stubs only: the gateway is the seam, so no test reaches `fetch`. The session
 * is pre-written into localStorage with the exact key and shape `AuthContext`
 * reads, which is how a reloaded tab looks.
 */
const { geoMock } = vi.hoisted(() => ({
  geoMock: vi.fn<() => { city: string | null }>(),
}));

vi.mock("../../lib/useGeo", () => ({
  useGeo: () => geoMock(),
}));

vi.mock("../../api/gateway", () => ({
  authApi: { becomeOrganizer: vi.fn(), login: vi.fn(), register: vi.fn() },
  eventsApi: {
    addSeats: vi.fn(),
    book: vi.fn(),
    create: vi.fn(),
    list: vi.fn(),
    mine: vi.fn(),
    remove: vi.fn(),
    update: vi.fn(),
  },
}));

const SESSION_KEY = "gatepass.session.v1";
const ACCOUNT = { id: "usr_1", email: "organizer@example.com" };
const ORGANIZER: AuthResponse = {
  token: "token-organizer",
  user: { ...ACCOUNT, role: "ORGANIZER" },
};

function writeSession(role: Role): void {
  localStorage.setItem(
    SESSION_KEY,
    JSON.stringify({ token: `token-${role}`, user: { ...ACCOUNT, role } }),
  );
}

function emptyPage(): Page<EventDto> {
  return { data: [], meta: { page: 1, pageSize: 48, total: 0 } };
}

function makeEvent(overrides: Partial<EventDto> = {}): EventDto {
  return {
    id: "evt_neon",
    code: "NEON-2027",
    name: "Neon Nights",
    venue: "Jawahar Kala Kendra",
    city: "Jaipur",
    category: "concert",
    startsAt: "2027-05-01T13:30:00.000Z",
    pricePaise: 149_950,
    currency: "INR",
    imageUrl: null,
    seatsTotal: 240,
    seatsAvailable: 240,
    organizerId: ACCOUNT.id,
    createdAt: "2026-12-12T00:00:00.000Z",
    updatedAt: "2026-12-12T00:00:00.000Z",
    ...overrides,
  };
}

type MonthKey = { year: number; month: number };

/** The fixed month every spec books into: 2027-05-14, 19:00 IST. */
const MAY_2027: MonthKey = { year: 2027, month: 4 };

/**
 * The picker opens on the value's month, or today's when the field is empty.
 * The spec computes the hops instead of assuming a month, so it does not rot.
 */
async function showMonth(
  user: ReturnType<typeof userEvent.setup>,
  scope: HTMLElement,
  from: MonthKey,
  target: MonthKey,
): Promise<void> {
  const steps = (target.year - from.year) * 12 + (target.month - from.month);
  const label = steps >= 0 ? "Next month" : "Previous month";

  for (let step = 0; step < Math.abs(steps); step += 1) {
    await user.click(within(scope).getByRole("button", { name: label }));
  }
}

/**
 * The themed date-and-time field: one popover sets the day, the hour and the
 * minute. `from` is the month the popover opens on, so the caller says what it
 * is looking at rather than the helper guessing.
 */
async function pickStart(
  user: ReturnType<typeof userEvent.setup>,
  scope: ReturnType<typeof within>,
  from: MonthKey,
  picks: { day: string; hour: string; minute: string },
): Promise<void> {
  await user.click(scope.getByRole("button", { name: "Starts at (IST)" }));
  const picker = await screen.findByRole("dialog", { name: "Starts at (IST) picker" });

  await showMonth(user, picker, from, MAY_2027);
  await user.click(
    within(within(picker).getByTestId("datefield-grid")).getByRole("button", {
      name: picks.day,
    }),
  );
  await user.click(
    within(within(picker).getByRole("group", { name: "Hour" })).getByRole("button", {
      name: picks.hour,
    }),
  );
  await user.click(
    within(within(picker).getByRole("group", { name: "Minute" })).getByRole("button", {
      name: picks.minute,
    }),
  );

  await user.keyboard("{Escape}");
  await waitFor(() =>
    expect(
      screen.queryByRole("dialog", { name: "Starts at (IST) picker" }),
    ).not.toBeInTheDocument(),
  );
}

/** Choose a category through the themed select (a listbox, never the OS menu). */
async function pickCategory(
  user: ReturnType<typeof userEvent.setup>,
  scope: ReturnType<typeof within>,
  label: string,
): Promise<void> {
  await user.click(scope.getByRole("button", { name: "Category" }));
  const listbox = await screen.findByRole("listbox", { name: "Category" });
  await user.click(within(listbox).getByRole("option", { name: label }));
}

/**
 * Text fields go through userEvent, while the number fields use
 * `fireEvent.change`: jsdom rejects the intermediate values userEvent types one
 * character at a time ("1499." is not a number), so a keystroke-driven fill
 * would silently drop digits.
 */
/** Everything but the start, so a spec can choose which field it leaves out. */
async function fillCreateDetails(
  user: ReturnType<typeof userEvent.setup>,
  overrides: { price?: boolean; seats?: boolean; venue?: boolean } = {},
): Promise<void> {
  const { getByLabelText } = screen;

  await user.type(getByLabelText("Code"), "neon-2027");
  await user.type(getByLabelText("Name"), "Neon Nights");
  if (overrides.venue !== false) {
    await user.type(getByLabelText("Venue"), "Jawahar Kala Kendra");
  }
  await pickCategory(user, within(document.body), "Concert");
  if (overrides.price !== false) {
    fireEvent.change(getByLabelText("Price per ticket (₹)"), {
      target: { value: "1499.50" },
    });
  }
  if (overrides.seats !== false) {
    fireEvent.change(getByLabelText("Seats total"), { target: { value: "240" } });
  }
}

async function fillCreateForm(user: ReturnType<typeof userEvent.setup>): Promise<void> {
  await fillCreateDetails(user);
  await pickStart(user, within(document.body), todayMonth(), {
    day: "14",
    hour: "19",
    minute: "00",
  });
}

describe("OrganizerPage — the form's pre-flight check", () => {
  it("refuses a create with no start date before it reaches the API", async () => {
    writeSession("ORGANIZER");
    vi.mocked(eventsApi.create).mockResolvedValue(makeEvent());
    const user = userEvent.setup();
    renderPage();

    await fillCreateDetails(user);
    await user.click(screen.getByRole("button", { name: "Create event" }));

    const start = screen.getByRole("button", { name: "Starts at (IST)" });
    expect(start).toHaveAttribute("aria-invalid", "true");
    expect(start).toHaveAttribute("aria-describedby", "event-starts-at-error");
    expect(screen.getByText("Choose a start date and time.")).toBeInTheDocument();
    expect(eventsApi.create).not.toHaveBeenCalled();
    // The picker is where the correction happens, so it takes the focus.
    expect(start).toHaveFocus();
  });

  it("refuses an empty price or seat count the same way", async () => {
    writeSession("ORGANIZER");
    vi.mocked(eventsApi.create).mockResolvedValue(makeEvent());
    const user = userEvent.setup();
    renderPage();

    await fillCreateDetails(user, { price: false, seats: false });
    await pickStart(user, within(document.body), todayMonth(), {
      day: "14",
      hour: "19",
      minute: "00",
    });

    // jsdom (and a browser) refuses a click on a `required` empty input before
    // the form sees it, so the guard is reached the way a browser that ignores
    // `required` would reach it: a submitted form, not a validated click.
    const form = screen
      .getByRole("button", { name: "Create event" })
      .closest("form") as HTMLFormElement;
    fireEvent.submit(form);

    expect(
      screen.getByText("must be a whole number of paise, zero or more"),
    ).toBeInTheDocument();
    expect(screen.getByText("must be a whole number of at least 1")).toBeInTheDocument();
    expect(eventsApi.create).not.toHaveBeenCalled();
    expect(screen.getByLabelText("Price per ticket (₹)")).toHaveFocus();
  });

  it("refuses an edit whose start date was cleared, without saving", async () => {
    writeSession("ORGANIZER");
    vi.mocked(eventsApi.mine).mockResolvedValue(pageOf(makeEvent()));
    vi.mocked(eventsApi.update).mockResolvedValue(makeEvent());
    const user = userEvent.setup();
    renderPage();

    const dialog = await openEdit(user);
    await user.click(within(dialog).getByRole("button", { name: "Starts at (IST)" }));
    const picker = await screen.findByRole("dialog", {
      name: "Starts at (IST) picker",
    });
    await user.click(within(picker).getByRole("button", { name: "Clear" }));

    expect(
      within(dialog).getByRole("button", { name: "Starts at (IST)" }),
    ).toHaveTextContent("Choose a date and time");

    await user.click(within(dialog).getByRole("button", { name: "Save changes" }));

    const start = within(dialog).getByRole("button", { name: "Starts at (IST)" });
    expect(start).toHaveAttribute("aria-invalid", "true");
    expect(start).toHaveAttribute("aria-describedby", "edit-starts-at-error");
    expect(within(dialog).getByText("Choose a start date and time.")).toBeInTheDocument();
    expect(eventsApi.update).not.toHaveBeenCalled();
    expect(start).toHaveFocus();
  });
});

describe("OrganizerPage — the venue's detected city", () => {
  const HINT = "From your location — edit freely.";

  it("prefills the venue from the detected city and says where it came from", () => {
    writeSession("ORGANIZER");
    geoMock.mockReturnValue({ city: "Jaipur" });
    renderPage();

    expect(screen.getByLabelText("Venue")).toHaveValue("Jaipur");
    expect(screen.getByText(HINT)).toBeInTheDocument();
  });

  it("lets the organizer's venue win, drops the hint and sends what they typed", async () => {
    writeSession("ORGANIZER");
    geoMock.mockReturnValue({ city: "Jaipur" });
    vi.mocked(eventsApi.create).mockResolvedValue(makeEvent());
    const user = userEvent.setup();
    renderPage();

    const venue = screen.getByLabelText("Venue");
    await user.clear(venue);
    await user.type(venue, "Narain Niwas Palace");

    expect(venue).toHaveValue("Narain Niwas Palace");
    expect(screen.queryByText(HINT)).not.toBeInTheDocument();

    await fillCreateDetails(user, { venue: false });
    await pickStart(user, within(document.body), todayMonth(), {
      day: "14",
      hour: "19",
      minute: "00",
    });
    await user.click(screen.getByRole("button", { name: "Create event" }));

    expect(eventsApi.create).toHaveBeenCalledWith(
      expect.objectContaining({ venue: "Narain Niwas Palace" }),
    );
  });

  it("leaves the venue empty when no city is detected", () => {
    writeSession("ORGANIZER");
    geoMock.mockReturnValue({ city: null });
    renderPage();

    expect(screen.getByLabelText("Venue")).toHaveValue("");
    expect(screen.queryByText(HINT)).not.toBeInTheDocument();
  });

  it("does not clobber a venue typed before the city arrives", async () => {
    writeSession("ORGANIZER");
    geoMock.mockReturnValue({ city: null });
    const user = userEvent.setup();
    renderPage();

    await user.type(screen.getByLabelText("Venue"), "Jawahar Kala Kendra");

    // The hook's answer lands as a re-render, long after the typing began.
    geoMock.mockReturnValue({ city: "Jaipur" });
    await user.type(screen.getByLabelText("Code"), "late");

    expect(screen.getByLabelText("Venue")).toHaveValue("Jawahar Kala Kendra");
    expect(screen.queryByText(HINT)).not.toBeInTheDocument();
  });

  it("keeps a venue the organizer cleared empty, and never prefills twice", async () => {
    writeSession("ORGANIZER");
    geoMock.mockReturnValue({ city: "Jaipur" });
    const user = userEvent.setup();
    renderPage();

    const venue = screen.getByLabelText("Venue");
    expect(venue).toHaveValue("Jaipur");

    await user.clear(venue);
    expect(venue).toHaveValue("");

    // A later render must not put the city back or resurrect the hint.
    await user.type(screen.getByLabelText("Code"), "cleared");

    expect(venue).toHaveValue("");
    expect(screen.queryByText(HINT)).not.toBeInTheDocument();
  });
});

/** Every render gets its own client so no test inherits another's cache. */
function renderPage(): QueryClient {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });

  render(
    <QueryClientProvider client={client}>
      <AuthProvider>
        <MemoryRouter>
          <OrganizerPage />
        </MemoryRouter>
      </AuthProvider>
    </QueryClientProvider>,
  );

  return client;
}

beforeEach(() => {
  vi.mocked(eventsApi.mine).mockResolvedValue(emptyPage());
  // No city unless a spec says otherwise: the shell's answer is optional.
  geoMock.mockReturnValue({ city: null });
});

describe("OrganizerPage — the role gate", () => {
  it("offers a USER the promotion instead of the console", () => {
    writeSession("USER");
    renderPage();

    expect(screen.getByRole("button", { name: "Become an organizer" })).toBeEnabled();
    expect(screen.getByText("Publish your own events on Gatepass.")).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "New event" })).not.toBeInTheDocument();
  });

  it("promotes a USER in place and reveals the console without a reload", async () => {
    writeSession("USER");
    vi.mocked(authApi.becomeOrganizer).mockResolvedValue(ORGANIZER);
    const user = userEvent.setup();
    renderPage();

    await user.click(screen.getByRole("button", { name: "Become an organizer" }));

    expect(
      await screen.findByRole("heading", { name: "New event" }),
    ).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Become an organizer" })).not.toBeInTheDocument();
    expect(authApi.becomeOrganizer).toHaveBeenCalledTimes(1);
  });
});

describe("OrganizerPage — creating an event", () => {
  it("submits rupees as integer paise and the IST start as a UTC instant", async () => {
    writeSession("ORGANIZER");
    vi.mocked(eventsApi.create).mockResolvedValue(makeEvent());
    const user = userEvent.setup();
    renderPage();

    await fillCreateForm(user);
    await user.click(screen.getByRole("button", { name: "Create event" }));

    expect(eventsApi.create).toHaveBeenCalledWith({
      code: "neon-2027",
      name: "Neon Nights",
      venue: "Jawahar Kala Kendra",
      category: "concert",
      startsAt: "2027-05-14T13:30:00.000Z",
      pricePaise: 149_950,
      seatsTotal: 240,
      imageUrl: null,
    });
  });
});

describe("OrganizerPage — the themed form fields", () => {
  it("offers the category as a listbox, never a native select", async () => {
    writeSession("ORGANIZER");
    vi.mocked(eventsApi.create).mockResolvedValue(makeEvent());
    const user = userEvent.setup();
    renderPage();

    // The owner's screenshot: a system menu over the cream form. Nothing in
    // the form may hand its popup to the browser any more.
    expect(document.querySelector("select")).toBeNull();
    expect(document.querySelector('input[type="datetime-local"]')).toBeNull();
    expect(
      screen.queryByRole("combobox", { name: "Category" }),
    ).not.toBeInTheDocument();

    const trigger = screen.getByRole("button", { name: "Category" });
    expect(trigger).toHaveClass("field");
    expect(trigger).toHaveTextContent("Concert");

    await fillCreateForm(user);

    await user.click(trigger);
    const listbox = await screen.findByRole("listbox", { name: "Category" });
    expect(within(listbox).getAllByRole("option").map((option) => option.textContent)).toEqual([
      "Concert",
      "Conference",
      "Sports",
      "Theatre",
      "Other",
    ]);
    await user.click(within(listbox).getByRole("option", { name: "Theatre" }));

    expect(trigger).toHaveTextContent("Theatre");

    await user.click(screen.getByRole("button", { name: "Create event" }));

    expect(eventsApi.create).toHaveBeenCalledWith(
      expect.objectContaining({ category: "theatre" }),
    );
  });

  it("sets the start with one popover and reads the chosen day and clock back", async () => {
    writeSession("ORGANIZER");
    vi.mocked(eventsApi.create).mockResolvedValue(makeEvent());
    const user = userEvent.setup();
    renderPage();

    await fillCreateForm(user);

    const start = screen.getByRole("button", { name: "Starts at (IST)" });
    expect(start).toHaveClass("field");
    expect(start).toHaveTextContent("14 May 2027 · 7:00 PM");
    expect(
      screen.queryByRole("dialog", { name: "Starts at (IST) picker" }),
    ).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Create event" }));

    expect(eventsApi.create).toHaveBeenCalledWith(
      expect.objectContaining({ startsAt: "2027-05-14T13:30:00.000Z" }),
    );
  });
});

describe("OrganizerPage — a successful create", () => {
  it("confirms the created code, clears the form, and refreshes both lists", async () => {
    writeSession("ORGANIZER");
    vi.mocked(eventsApi.create).mockResolvedValue(makeEvent());
    const user = userEvent.setup();
    const client = renderPage();
    const invalidate = vi.spyOn(client, "invalidateQueries");

    await fillCreateForm(user);
    await user.click(screen.getByRole("button", { name: "Create event" }));

    expect(await screen.findByRole("status")).toHaveTextContent(
      "Event created. NEON-2027",
    );
    expect(screen.getByLabelText("Code")).toHaveValue("");
    // The refetch itself is the list behaviour's assertion; here the contract
    // is that both caches are invalidated (no list query is mounted yet).
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ["events"] });
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ["my-events"] });
  });
});

describe("OrganizerPage — a create the API refuses", () => {
  it("names a taken event code instead of showing a generic failure", async () => {
    writeSession("ORGANIZER");
    vi.mocked(eventsApi.create).mockRejectedValue(
      new ApiError(409, "EVENT_CODE_TAKEN", "That event code is already in use.", {
        code: "is already taken",
      }),
    );
    const user = userEvent.setup();
    renderPage();

    await fillCreateForm(user);
    await user.click(screen.getByRole("button", { name: "Create event" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "That event code is already in use.",
    );
  });

  it("shows a VALIDATION message and puts each field error under its field", async () => {
    writeSession("ORGANIZER");
    vi.mocked(eventsApi.create).mockRejectedValue(
      new ApiError(400, "VALIDATION", "pricePaise must be at least 0.", {
        pricePaise: "must be at least 0",
      }),
    );
    const user = userEvent.setup();
    renderPage();

    await fillCreateForm(user);
    await user.click(screen.getByRole("button", { name: "Create event" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "pricePaise must be at least 0.",
    );
    const priceField = screen
      .getByLabelText("Price per ticket (₹)")
      .closest("div") as HTMLElement;
    expect(within(priceField).getByText("must be at least 0")).toBeInTheDocument();
  });
});

function pageOf(...events: EventDto[]): Page<EventDto> {
  return { data: events, meta: { page: 1, pageSize: 48, total: events.length } };
}

describe("OrganizerPage — the caller's events", () => {
  it("lists each event in a table row with code, name, IST date, seats, price and three actions", async () => {
    writeSession("ORGANIZER");
    const event = makeEvent({ seatsAvailable: 37, pricePaise: 149_900 });
    vi.mocked(eventsApi.mine).mockResolvedValue(pageOf(event));
    renderPage();

    const row = (await screen.findByText("Neon Nights")).closest("tr") as HTMLElement;
    // Frame 04's date cell is two lines — the day, then the clock — so the
    // single-line "… · …" stamp cannot survive whole. Both halves still must.
    const [day, clock] = formatIST(event.startsAt).split(" · ");
    expect(eventsApi.mine).toHaveBeenCalledWith({ pageSize: 48 });
    expect(row).toHaveTextContent("NEON-2027");
    expect(row).toHaveTextContent(day ?? "");
    expect(row).toHaveTextContent(clock ?? "");
    expect(row).toHaveTextContent("seats 37/240");
    expect(row).toHaveTextContent(formatINR(149_900));

    // The visible text is the verb; the accessible name names the row so a
    // screen-reader user is not offered three identical "Edit" buttons.
    expect(within(row).getByRole("button", { name: "Edit NEON-2027" })).toHaveTextContent(
      "Edit",
    );
    expect(
      within(row).getByRole("button", { name: "Add seats NEON-2027" }),
    ).toHaveTextContent("Add seats");
    expect(within(row).getByRole("button", { name: "Delete NEON-2027" })).toHaveTextContent(
      "Delete",
    );
  });

  it("names the six columns and points the header action at the create section", async () => {
    writeSession("ORGANIZER");
    vi.mocked(eventsApi.mine).mockResolvedValue(pageOf(makeEvent()));
    renderPage();

    await screen.findByText("Neon Nights");

    expect(
      screen.getAllByRole("columnheader").map((cell) => cell.textContent),
    ).toEqual(["Code", "Name", "Date", "Seats", "Price", "Actions"]);

    // §7.4's "New event" is a jump link, not a second create path: the form it
    // targets is the Phase 7 one, unchanged.
    expect(screen.getByRole("link", { name: "New event" })).toHaveAttribute(
      "href",
      "#new-event",
    );
    const createSection = document.getElementById("new-event") as HTMLElement;
    expect(within(createSection).getByRole("heading", { name: "New event" })).toBeInTheDocument();
    expect(screen.getByRole("table").parentElement).toHaveClass("overflow-x-auto");
  });

  it("says No events yet. when the caller has none", async () => {
    writeSession("ORGANIZER");
    renderPage();

    expect(await screen.findByText("No events yet.")).toBeInTheDocument();
  });

  it("shows a loading skeleton before the list arrives", () => {
    writeSession("ORGANIZER");
    vi.mocked(eventsApi.mine).mockReturnValue(new Promise<Page<EventDto>>(() => {}));
    renderPage();

    expect(screen.getByRole("status")).toHaveTextContent("Loading events…");
  });

  it("shows the list error state and retries", async () => {
    writeSession("ORGANIZER");
    vi.mocked(eventsApi.mine)
      .mockRejectedValueOnce(new ApiError(500, "INTERNAL", "Internal error"))
      .mockResolvedValue(pageOf(makeEvent()));
    const user = userEvent.setup();
    renderPage();

    expect(await screen.findByRole("alert")).toHaveTextContent("Something went wrong.");
    await user.click(screen.getByRole("button", { name: "Retry" }));

    expect(await screen.findByText("Neon Nights")).toBeInTheDocument();
    expect(eventsApi.mine).toHaveBeenCalledTimes(2);
  });

  it("refreshes the list after a create", async () => {
    writeSession("ORGANIZER");
    vi.mocked(eventsApi.mine)
      .mockResolvedValueOnce(emptyPage())
      .mockResolvedValue(pageOf(makeEvent()));
    vi.mocked(eventsApi.create).mockResolvedValue(makeEvent());
    const user = userEvent.setup();
    renderPage();

    expect(await screen.findByText("No events yet.")).toBeInTheDocument();

    await fillCreateForm(user);
    await user.click(screen.getByRole("button", { name: "Create event" }));

    expect(await screen.findByRole("status")).toHaveTextContent(
      "Event created. NEON-2027",
    );
    expect(await screen.findByText("Neon Nights")).toBeInTheDocument();
    await waitFor(() => expect(eventsApi.mine).toHaveBeenCalledTimes(2));
  });
});

/** The two rows every filter spec narrows between: one selling, one sold out. */
function neonAndDerby(): Page<EventDto> {
  return pageOf(
    makeEvent({ seatsAvailable: 37, pricePaise: 149_900 }),
    makeEvent({
      id: "evt_derby",
      code: "DERBY-2027",
      name: "Rajasthan Derby",
      venue: "Sawai Mansingh Stadium",
      category: "sports",
      startsAt: "2027-03-14T10:30:00.000Z",
      seatsTotal: 500,
      seatsAvailable: 0,
      pricePaise: 89_900,
    }),
  );
}

describe("OrganizerPage — the console summary", () => {
  it("derives the four tiles from the caller's events and invents nothing", async () => {
    writeSession("ORGANIZER");
    vi.mocked(eventsApi.mine).mockResolvedValue(
      pageOf(
        makeEvent({ seatsTotal: 240, seatsAvailable: 240, pricePaise: 149_900 }),
        makeEvent({
          id: "evt_jazz",
          code: "JAZZ-2027",
          name: "Winter Jazz",
          venue: "Narain Niwas Palace",
          category: "concert",
          seatsTotal: 100,
          seatsAvailable: 0,
          pricePaise: 99_900,
        }),
      ),
    );
    renderPage();

    await screen.findByText("Neon Nights");

    // Count, seats offered, seats left and the mean price — all of it is the
    // `/mine` page's own arithmetic, so no tile can claim a booking or a rupee
    // the console was never told about.
    expect(screen.getByText("Events").parentElement).toHaveTextContent("2");
    expect(screen.getByText("Seats offered").parentElement).toHaveTextContent("340");
    expect(screen.getByText("Seats left").parentElement).toHaveTextContent("240");
    expect(screen.getByText("Average price").parentElement).toHaveTextContent(
      formatINR(124_900),
    );

    // Read-out, not announcement: the numbers are not pushed through a live
    // region, so a refetch cannot read four totals aloud on every write.
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
  });
});

/** Open a console filter chip, then choose one row of its listbox. */
async function chooseFilter(
  user: ReturnType<typeof userEvent.setup>,
  trigger: string,
  option: string,
): Promise<void> {
  await user.click(screen.getByRole("button", { name: trigger }));
  const listbox = await screen.findByRole("listbox", { name: trigger });
  await user.click(within(listbox).getByRole("option", { name: option }));
  await waitFor(() => expect(screen.queryByRole("listbox")).not.toBeInTheDocument());
}

describe("OrganizerPage — an admin's console", () => {
  it("badges an admin's console and attributes the totals to every organizer", async () => {
    writeSession("ADMIN");
    vi.mocked(eventsApi.mine).mockResolvedValue(
      pageOf(
        makeEvent({ seatsTotal: 240, seatsAvailable: 240, pricePaise: 149_900 }),
        makeEvent({
          id: "evt_derby",
          code: "DERBY-2027",
          name: "Rajasthan Derby",
          category: "sports",
          seatsTotal: 500,
          seatsAvailable: 500,
          pricePaise: 89_900,
        }),
      ),
    );
    renderPage();

    await screen.findByText("Neon Nights");

    expect(screen.getByText("Admin · all events")).toBeInTheDocument();
    // The totals are the platform's, so the caption names the platform.
    expect(screen.getByText("across all organizers")).toBeInTheDocument();
    expect(screen.queryByText("across every event")).not.toBeInTheDocument();
    expect(screen.getByText("Seats offered").parentElement).toHaveTextContent("740");
    // The rows and their actions are the ordinary console's.
    expect(screen.getByRole("button", { name: "Edit NEON-2027" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Add seats DERBY-2027" })).toBeInTheDocument();
  });

  it("keeps an organizer's console unbranded and its copy as it was", async () => {
    writeSession("ORGANIZER");
    vi.mocked(eventsApi.mine).mockResolvedValue(pageOf(makeEvent()));
    renderPage();

    await screen.findByText("Neon Nights");

    expect(screen.queryByText("Admin · all events")).not.toBeInTheDocument();
    expect(screen.getByText("across every event")).toBeInTheDocument();
    expect(screen.queryByText("across all organizers")).not.toBeInTheDocument();
  });

  it("adds the organizer's email to an admin's rows, not to the name cell", async () => {
    writeSession("ADMIN");
    vi.mocked(eventsApi.mine).mockResolvedValue(
      pageOf(
        makeEvent({ organizerEmail: "organizer@example.com" }),
        makeEvent({
          id: "evt_derby",
          code: "DERBY-2027",
          name: "Rajasthan Derby",
          category: "sports",
          organizerEmail: "second@example.com",
        }),
      ),
    );
    renderPage();

    await screen.findByText("Neon Nights");

    expect(screen.getAllByRole("columnheader").map((cell) => cell.textContent)).toEqual([
      "Code",
      "Name",
      "Organizer",
      "Date",
      "Seats",
      "Price",
      "Actions",
    ]);

    const row = screen.getByText("Neon Nights").closest("tr") as HTMLElement;
    const email = within(row).getByText("organizer@example.com");
    expect(email).toHaveAttribute("title", "organizer@example.com");
    expect(email).toHaveClass("truncate");

    // The name cell keeps its venue sub-line; the email gets a cell of its own.
    const subline = within(row).getByText("Jawahar Kala Kendra");
    expect(subline.closest("td")).not.toBe(email.closest("td"));
  });

  it("shows an em dash when an admin's row has no organizer email", async () => {
    writeSession("ADMIN");
    vi.mocked(eventsApi.mine).mockResolvedValue(pageOf(makeEvent()));
    renderPage();

    const row = (await screen.findByText("Neon Nights")).closest("tr") as HTMLElement;
    const dash = within(row).getByText("—");
    expect(dash).toBeInTheDocument();
    expect(dash).not.toHaveAttribute("title");
  });

  it("tells an admin when the platform has no events yet", async () => {
    writeSession("ADMIN");
    renderPage();

    expect(await screen.findByText("No events on the platform yet.")).toBeInTheDocument();
    expect(screen.queryByText("No events yet.")).not.toBeInTheDocument();
  });
});

describe("OrganizerPage — filtering the console", () => {
  it("narrows the page by name, then by code, as the organizer types", async () => {
    writeSession("ORGANIZER");
    vi.mocked(eventsApi.mine).mockResolvedValue(neonAndDerby());
    const user = userEvent.setup();
    renderPage();

    await screen.findByText("Neon Nights");
    const find = screen.getByLabelText("Find an event");

    await user.type(find, "derby");
    expect(screen.getByText("Rajasthan Derby")).toBeInTheDocument();
    expect(screen.queryByText("Neon Nights")).not.toBeInTheDocument();

    await user.clear(find);
    await user.type(find, "neon-2027");
    expect(screen.getByText("Neon Nights")).toBeInTheDocument();
    expect(screen.queryByText("Rajasthan Derby")).not.toBeInTheDocument();
  });

  it("opens a themed listbox instead of the browser's grey native menu", async () => {
    writeSession("ORGANIZER");
    vi.mocked(eventsApi.mine).mockResolvedValue(neonAndDerby());
    const user = userEvent.setup();
    renderPage();

    await screen.findByText("Neon Nights");

    // The old control was a <select>, i.e. whatever popup the OS draws.
    expect(
      screen.queryByRole("combobox", { name: "Filter by category" }),
    ).not.toBeInTheDocument();

    const trigger = screen.getByRole("button", { name: "Filter by category" });
    expect(trigger).toHaveAttribute("aria-haspopup", "listbox");
    expect(trigger).toHaveAttribute("aria-expanded", "false");
    expect(trigger).toHaveTextContent("All categories");

    await user.click(trigger);

    const listbox = await screen.findByRole("listbox", { name: "Filter by category" });
    expect(screen.getByRole("button", { name: "Filter by category" })).toHaveAttribute(
      "aria-expanded",
      "true",
    );
    expect(within(listbox).getAllByRole("option").map((option) => option.textContent)).toEqual([
      "All categories",
      "Concert",
      "Conference",
      "Sports",
      "Theatre",
      "Other",
    ]);
    expect(within(listbox).getByRole("option", { name: "All categories" })).toHaveAttribute(
      "aria-selected",
      "true",
    );
    expect(within(listbox).getByRole("option", { name: "Sports" })).toHaveAttribute(
      "aria-selected",
      "false",
    );

    await user.click(within(listbox).getByRole("option", { name: "Sports" }));

    expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
    const chosen = screen.getByRole("button", { name: "Filter by category" });
    expect(chosen).toHaveTextContent("Sports");
    // A choice hands the keyboard back to the chip that opened the list.
    expect(chosen).toHaveFocus();
    expect(screen.getByText("Rajasthan Derby")).toBeInTheDocument();
    expect(screen.queryByText("Neon Nights")).not.toBeInTheDocument();
  });

  it("filters by category and by on-sale / sold-out status, leaving the totals alone", async () => {
    writeSession("ORGANIZER");
    vi.mocked(eventsApi.mine).mockResolvedValue(neonAndDerby());
    const user = userEvent.setup();
    renderPage();

    await screen.findByText("Neon Nights");

    await chooseFilter(user, "Filter by category", "Sports");
    expect(screen.getByText("Rajasthan Derby")).toBeInTheDocument();
    expect(screen.queryByText("Neon Nights")).not.toBeInTheDocument();

    // The summary describes the console's events, not the narrowed table, so
    // a filter can never change a total.
    expect(screen.getByText("Events").parentElement).toHaveTextContent("2");
    expect(screen.getByText("Seats offered").parentElement).toHaveTextContent("740");

    await chooseFilter(user, "Filter by category", "All categories");
    await chooseFilter(user, "Filter by status", "Sold out");
    expect(screen.getByText("Rajasthan Derby")).toBeInTheDocument();
    expect(screen.queryByText("Neon Nights")).not.toBeInTheDocument();

    await chooseFilter(user, "Filter by status", "On sale");
    expect(screen.getByText("Neon Nights")).toBeInTheDocument();
    expect(screen.queryByText("Rajasthan Derby")).not.toBeInTheDocument();
  });

  it("shows a real empty state, not an empty table, and clearing brings the rows back", async () => {
    writeSession("ORGANIZER");
    vi.mocked(eventsApi.mine).mockResolvedValue(neonAndDerby());
    const user = userEvent.setup();
    renderPage();

    await screen.findByText("Neon Nights");
    await user.type(screen.getByLabelText("Find an event"), "nothing-like-this");

    expect(screen.getByText("No events match those filters.")).toBeInTheDocument();
    expect(screen.queryByRole("table")).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Clear filters" }));

    expect(await screen.findByText("Neon Nights")).toBeInTheDocument();
    expect(screen.getByRole("table")).toBeInTheDocument();
  });
});

/** The row's Edit button, then the dialog it must open. */
async function openEdit(user: ReturnType<typeof userEvent.setup>): Promise<HTMLElement> {
  await screen.findByText("Neon Nights");
  await user.click(screen.getByRole("button", { name: "Edit NEON-2027" }));
  return screen.findByRole("dialog");
}

describe("OrganizerPage — editing an event", () => {
  it("opens prefilled from the row, with the stored instant shown as an IST wall clock", async () => {
    writeSession("ORGANIZER");
    vi.mocked(eventsApi.mine).mockResolvedValue(
      pageOf(makeEvent({ seatsAvailable: 37, pricePaise: 149_950 })),
    );
    const user = userEvent.setup();
    renderPage();

    const dialog = await openEdit(user);

    expect(dialog).toHaveAttribute("aria-modal", "true");
    expect(dialog).toHaveAccessibleName("Edit event");
    expect(within(dialog).getByLabelText("Code")).toHaveValue("NEON-2027");
    expect(within(dialog).getByLabelText("Name")).toHaveValue("Neon Nights");
    expect(within(dialog).getByLabelText("Venue")).toHaveValue("Jawahar Kala Kendra");
    expect(within(dialog).getByRole("button", { name: "Category" })).toHaveTextContent(
      "Concert",
    );
    // 2027-05-01T13:30:00.000Z is 19:00 in Jaipur, shown as the wall clock.
    expect(
      within(dialog).getByRole("button", { name: "Starts at (IST)" }),
    ).toHaveTextContent("01 May 2027 · 7:00 PM");
    expect(within(dialog).getByLabelText("Price per ticket (₹)")).toHaveValue(1499.5);
    expect(within(dialog).getByLabelText("Image URL (optional)")).toHaveValue("");
    expect(within(dialog).getByLabelText("Code")).toHaveFocus();
    // Inventory grows through add-seats only, so the edit form has no seats field.
    expect(within(dialog).queryByLabelText("Seats total")).not.toBeInTheDocument();
  });

  it("sends only the fields that changed, as integer paise and a UTC instant, then refreshes both lists", async () => {
    writeSession("ORGANIZER");
    const event = makeEvent({ seatsAvailable: 37, pricePaise: 149_950 });
    const updated = makeEvent({ name: "Neon Nights Reloaded", pricePaise: 159_950 });
    vi.mocked(eventsApi.mine)
      .mockResolvedValueOnce(pageOf(event))
      .mockResolvedValue(pageOf(updated));
    vi.mocked(eventsApi.update).mockResolvedValue(updated);
    const user = userEvent.setup();
    const client = renderPage();
    const invalidate = vi.spyOn(client, "invalidateQueries");

    const dialog = await openEdit(user);
    await user.clear(within(dialog).getByLabelText("Name"));
    await user.type(within(dialog).getByLabelText("Name"), "Neon Nights Reloaded");
    await pickCategory(user, within(dialog), "Theatre");
    // The dialog opens on the stored month (May 2027), so no month hopping.
    await pickStart(user, within(dialog), MAY_2027, {
      day: "14",
      hour: "20",
      minute: "00",
    });
    fireEvent.change(within(dialog).getByLabelText("Price per ticket (₹)"), {
      target: { value: "1599.50" },
    });
    await user.click(within(dialog).getByRole("button", { name: "Save changes" }));

    // PUT is PATCH-shaped: unchanged code, venue and image are not resent.
    expect(eventsApi.update).toHaveBeenCalledWith("evt_neon", {
      name: "Neon Nights Reloaded",
      category: "theatre",
      startsAt: "2027-05-14T14:30:00.000Z",
      pricePaise: 159_950,
    });

    expect(await screen.findByRole("status")).toHaveTextContent(
      "Event updated. NEON-2027",
    );
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ["my-events"] });
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ["events"] });
    expect(await screen.findByText("Neon Nights Reloaded")).toBeInTheDocument();
    await waitFor(() => expect(eventsApi.mine).toHaveBeenCalledTimes(2));
  });

  it("edits a name on a past event without resending its past start", async () => {
    writeSession("ORGANIZER");
    const past = makeEvent({ startsAt: "2020-02-14T13:30:00.000Z" });
    const updated = { ...past, name: "Neon Nights Archive" };
    vi.mocked(eventsApi.mine).mockResolvedValue(pageOf(past));
    vi.mocked(eventsApi.update).mockResolvedValue(updated);
    const user = userEvent.setup();
    renderPage();

    const dialog = await openEdit(user);
    await user.clear(within(dialog).getByLabelText("Name"));
    await user.type(within(dialog).getByLabelText("Name"), "Neon Nights Archive");
    await user.click(within(dialog).getByRole("button", { name: "Save changes" }));

    expect(eventsApi.update).toHaveBeenCalledWith("evt_neon", {
      name: "Neon Nights Archive",
    });
    expect(await screen.findByRole("status")).toHaveTextContent("Event updated. NEON-2027");
  });

  it("does not offer to save a dialog nobody changed", async () => {
    writeSession("ORGANIZER");
    vi.mocked(eventsApi.mine).mockResolvedValue(pageOf(makeEvent()));
    const user = userEvent.setup();
    renderPage();

    const dialog = await openEdit(user);

    expect(within(dialog).getByRole("button", { name: "Save changes" })).toBeDisabled();
  });
});

/** A promise whose settlement the test decides, for the pending-state case. */
function deferred<T>(): { promise: Promise<T>; resolve: (value: T) => void } {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((settle) => {
    resolve = settle;
  });
  return { promise, resolve };
}

describe("OrganizerPage — console feedback", () => {
  it("does not leave an old confirmation over a new action", async () => {
    writeSession("ORGANIZER");
    vi.mocked(eventsApi.mine).mockResolvedValue(pageOf(makeEvent()));
    vi.mocked(eventsApi.update).mockResolvedValue(makeEvent({ name: "Neon Nights!" }));
    const user = userEvent.setup();
    renderPage();

    const dialog = await openEdit(user);
    await user.type(within(dialog).getByLabelText("Name"), "!");
    await user.click(within(dialog).getByRole("button", { name: "Save changes" }));
    expect(await screen.findByText("Event updated. NEON-2027")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Add seats NEON-2027" }));
    await screen.findByRole("dialog");

    expect(screen.queryByText("Event updated. NEON-2027")).not.toBeInTheDocument();
  });
});

describe("OrganizerPage — dismissing the edit dialog", () => {
  it("closes on Escape", async () => {
    writeSession("ORGANIZER");
    vi.mocked(eventsApi.mine).mockResolvedValue(pageOf(makeEvent()));
    const user = userEvent.setup();
    renderPage();

    await openEdit(user);
    fireEvent.keyDown(document, { key: "Escape" });

    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  });

  it("closes on the Close button", async () => {
    writeSession("ORGANIZER");
    vi.mocked(eventsApi.mine).mockResolvedValue(pageOf(makeEvent()));
    const user = userEvent.setup();
    renderPage();

    const dialog = await openEdit(user);
    await user.click(within(dialog).getByRole("button", { name: "Close" }));

    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  });

  it("closes when the backdrop is pressed, and not when the panel is", async () => {
    writeSession("ORGANIZER");
    vi.mocked(eventsApi.mine).mockResolvedValue(pageOf(makeEvent()));
    const user = userEvent.setup();
    renderPage();

    const dialog = await openEdit(user);
    const backdrop = dialog.parentElement as HTMLElement;

    fireEvent.mouseDown(dialog);
    expect(screen.getByRole("dialog")).toBeInTheDocument();

    fireEvent.mouseDown(backdrop);
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  });

  it("closes only the date picker on Escape, not the dialog that owns it", async () => {
    writeSession("ORGANIZER");
    vi.mocked(eventsApi.mine).mockResolvedValue(pageOf(makeEvent()));
    vi.mocked(eventsApi.update).mockResolvedValue(makeEvent());
    const user = userEvent.setup();
    renderPage();

    const dialog = await openEdit(user);
    await user.click(within(dialog).getByRole("button", { name: "Starts at (IST)" }));

    expect(
      await screen.findByRole("dialog", { name: "Starts at (IST) picker" }),
    ).toBeInTheDocument();

    await user.keyboard("{Escape}");

    expect(
      screen.queryByRole("dialog", { name: "Starts at (IST) picker" }),
    ).not.toBeInTheDocument();
    // The nested layer swallowed Escape; the edit dialog is still open.
    expect(screen.getByRole("dialog", { name: "Edit event" })).toBeInTheDocument();
  });

  it("disables the submit button while the update is in flight", async () => {
    writeSession("ORGANIZER");
    vi.mocked(eventsApi.mine).mockResolvedValue(pageOf(makeEvent()));
    const update = deferred<EventDto>();
    vi.mocked(eventsApi.update).mockReturnValue(update.promise);
    const user = userEvent.setup();
    renderPage();

    const dialog = await openEdit(user);
    await user.type(within(dialog).getByLabelText("Name"), "!");
    await user.click(within(dialog).getByRole("button", { name: "Save changes" }));

    expect(within(dialog).getByRole("button", { name: "Save changes" })).toBeDisabled();
    expect(screen.getByRole("dialog")).toBeInTheDocument();

    update.resolve(makeEvent());
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  });
});

describe("OrganizerPage — a write in flight owns the dialog", () => {
  it("ignores Escape, Close and the backdrop while an edit is pending", async () => {
    writeSession("ORGANIZER");
    vi.mocked(eventsApi.mine).mockResolvedValue(pageOf(makeEvent()));
    const update = deferred<EventDto>();
    vi.mocked(eventsApi.update).mockReturnValue(update.promise);
    const user = userEvent.setup();
    renderPage();

    const dialog = await openEdit(user);
    await user.type(within(dialog).getByLabelText("Name"), "!");
    await user.click(within(dialog).getByRole("button", { name: "Save changes" }));

    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    expect(within(dialog).getByRole("button", { name: "Close" })).toBeDisabled();
    fireEvent.mouseDown(dialog.parentElement as HTMLElement);
    expect(screen.getByRole("dialog")).toBeInTheDocument();

    update.resolve(makeEvent());
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  });

  it("does not let Keep event dismiss a delete that is already in flight", async () => {
    writeSession("ORGANIZER");
    vi.mocked(eventsApi.mine).mockResolvedValue(pageOf(makeEvent()));
    const removal = deferred<void>();
    vi.mocked(eventsApi.remove).mockReturnValue(removal.promise);
    const user = userEvent.setup();
    renderPage();

    const dialog = await openDelete(user);
    await user.click(within(dialog).getByRole("button", { name: "Delete event" }));

    expect(within(dialog).getByRole("button", { name: "Keep event" })).toBeDisabled();
    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.getByRole("dialog")).toBeInTheDocument();

    removal.resolve();
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  });

  it("locks the page behind a dialog and restores it on close", async () => {
    writeSession("ORGANIZER");
    vi.mocked(eventsApi.mine).mockResolvedValue(pageOf(makeEvent()));
    const user = userEvent.setup();
    renderPage();

    const dialog = await openEdit(user);
    expect(document.body.style.overflow).toBe("hidden");

    await user.click(within(dialog).getByRole("button", { name: "Close" }));

    await waitFor(() => expect(document.body.style.overflow).toBe(""));
  });
});

describe("OrganizerPage — an update the API refuses", () => {
  async function editThenSave(
    user: ReturnType<typeof userEvent.setup>,
  ): Promise<HTMLElement> {
    const dialog = await openEdit(user);
    // A clean dialog cannot be saved (only changed fields are sent), so every
    // refusal spec first makes one edit.
    await user.type(within(dialog).getByLabelText("Name"), "!");
    await user.click(within(dialog).getByRole("button", { name: "Save changes" }));
    return dialog;
  }

  it("names a taken event code", async () => {
    writeSession("ORGANIZER");
    vi.mocked(eventsApi.mine).mockResolvedValue(pageOf(makeEvent()));
    vi.mocked(eventsApi.update).mockRejectedValue(
      new ApiError(409, "EVENT_CODE_TAKEN", "That event code is already in use."),
    );
    const user = userEvent.setup();
    renderPage();

    const dialog = await editThenSave(user);

    expect(await within(dialog).findByRole("alert")).toHaveTextContent(
      "That event code is already in use.",
    );
    expect(screen.getByRole("dialog")).toBeInTheDocument();
  });

  it("shows a VALIDATION message and puts each field error under its field", async () => {
    writeSession("ORGANIZER");
    vi.mocked(eventsApi.mine).mockResolvedValue(pageOf(makeEvent()));
    vi.mocked(eventsApi.update).mockRejectedValue(
      new ApiError(400, "VALIDATION", "startsAt must be in the future.", {
        startsAt: "must be in the future",
      }),
    );
    const user = userEvent.setup();
    renderPage();

    const dialog = await editThenSave(user);

    expect(await within(dialog).findByRole("alert")).toHaveTextContent(
      "startsAt must be in the future.",
    );
    // The control is a button now, so "the error under its field" is proven by
    // Field's own wiring: the trigger is marked invalid and described by the
    // message, which is rendered in the same dialog.
    const field = within(dialog).getByRole("button", { name: "Starts at (IST)" });
    expect(field).toHaveAttribute("aria-invalid", "true");
    expect(field).toHaveAttribute("aria-describedby", "edit-starts-at-error");
    expect(within(dialog).getByText("must be in the future")).toBeInTheDocument();
  });

  it("says you don't manage this event on a 403", async () => {
    writeSession("ORGANIZER");
    vi.mocked(eventsApi.mine).mockResolvedValue(pageOf(makeEvent()));
    vi.mocked(eventsApi.update).mockRejectedValue(new ApiError(403, "FORBIDDEN", "Forbidden"));
    const user = userEvent.setup();
    renderPage();

    const dialog = await editThenSave(user);
    const alert = await within(dialog).findByRole("alert");

    expect(alert.textContent).toBe("You don't manage this event.");
  });

  it("reports a vanished event and refetches the list", async () => {
    writeSession("ORGANIZER");
    vi.mocked(eventsApi.mine)
      .mockResolvedValueOnce(pageOf(makeEvent()))
      .mockResolvedValue(emptyPage());
    vi.mocked(eventsApi.update).mockRejectedValue(
      new ApiError(404, "EVENT_NOT_FOUND", "Event not found"),
    );
    const user = userEvent.setup();
    renderPage();

    const dialog = await editThenSave(user);

    expect(await within(dialog).findByRole("alert")).toHaveTextContent(
      "This event no longer exists.",
    );
    await waitFor(() => expect(eventsApi.mine).toHaveBeenCalledTimes(2));
  });
});

async function openAddSeats(
  user: ReturnType<typeof userEvent.setup>,
  code = "NEON-2027",
): Promise<HTMLElement> {
  await screen.findByText("Neon Nights");
  await user.click(screen.getByRole("button", { name: `Add seats ${code}` }));
  return screen.findByRole("dialog");
}

describe("OrganizerPage — adding seats", () => {
  it("opens with a labelled 1-10000 input defaulting to 10", async () => {
    writeSession("ORGANIZER");
    vi.mocked(eventsApi.mine).mockResolvedValue(
      pageOf(makeEvent({ seatsAvailable: 37, seatsTotal: 240 })),
    );
    const user = userEvent.setup();
    renderPage();

    const dialog = await openAddSeats(user);

    expect(dialog).toHaveAccessibleName("Add seats");
    const seats = within(dialog).getByLabelText("Seats to add");
    expect(seats).toHaveValue(10);
    expect(seats).toHaveAttribute("min", "1");
    expect(seats).toHaveAttribute("max", "10000");
  });

  it("adds the requested seats, confirms the code and refreshes the row", async () => {
    writeSession("ORGANIZER");
    const event = makeEvent({ seatsAvailable: 37, seatsTotal: 240 });
    const grown = makeEvent({ seatsAvailable: 62, seatsTotal: 265 });
    vi.mocked(eventsApi.mine)
      .mockResolvedValueOnce(pageOf(event))
      .mockResolvedValue(pageOf(grown));
    vi.mocked(eventsApi.addSeats).mockResolvedValue(grown);
    const user = userEvent.setup();
    const client = renderPage();
    const invalidate = vi.spyOn(client, "invalidateQueries");

    const dialog = await openAddSeats(user);
    fireEvent.change(within(dialog).getByLabelText("Seats to add"), {
      target: { value: "25" },
    });
    await user.click(within(dialog).getByRole("button", { name: "Add seats" }));

    expect(eventsApi.addSeats).toHaveBeenCalledWith("evt_neon", 25);
    expect(await screen.findByRole("status")).toHaveTextContent(
      "Seats added. NEON-2027",
    );
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ["my-events"] });
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ["events"] });
    await waitFor(() =>
      expect(screen.getByText("Neon Nights").closest("tr")).toHaveTextContent(
        "seats 62/265",
      ),
    );
  });

  it("refuses a count outside 1-10000 before it reaches the API", async () => {
    writeSession("ORGANIZER");
    vi.mocked(eventsApi.mine).mockResolvedValue(pageOf(makeEvent()));
    const user = userEvent.setup();
    renderPage();

    const dialog = await openAddSeats(user);
    const input = within(dialog).getByLabelText("Seats to add");
    fireEvent.change(input, { target: { value: "10001" } });

    // A click would be stopped by the browser's own constraint validation
    // before React sees it, which is the input's first line of defence. The
    // submit dispatch is the pasted / noValidate path the client guard owns.
    fireEvent.submit(input.closest("form") as HTMLFormElement);

    expect(eventsApi.addSeats).not.toHaveBeenCalled();
    expect(await within(dialog).findByRole("alert")).toHaveTextContent(
      "Enter a whole number between 1 and 10 000.",
    );
  });

  it("shows a VALIDATION message and the seats field error", async () => {
    writeSession("ORGANIZER");
    vi.mocked(eventsApi.mine).mockResolvedValue(pageOf(makeEvent()));
    vi.mocked(eventsApi.addSeats).mockRejectedValue(
      new ApiError(400, "VALIDATION", "seats must be at most 10000.", {
        seats: "must be at most 10000",
      }),
    );
    const user = userEvent.setup();
    renderPage();

    const dialog = await openAddSeats(user);
    await user.click(within(dialog).getByRole("button", { name: "Add seats" }));

    expect(await within(dialog).findByRole("alert")).toHaveTextContent(
      "seats must be at most 10000.",
    );
    const field = within(dialog).getByLabelText("Seats to add").closest("div") as HTMLElement;
    expect(within(field).getByText("must be at most 10000")).toBeInTheDocument();
  });

  it("says you don't manage this event on a 403", async () => {
    writeSession("ORGANIZER");
    vi.mocked(eventsApi.mine).mockResolvedValue(pageOf(makeEvent()));
    vi.mocked(eventsApi.addSeats).mockRejectedValue(
      new ApiError(403, "FORBIDDEN", "Forbidden"),
    );
    const user = userEvent.setup();
    renderPage();

    const dialog = await openAddSeats(user);
    await user.click(within(dialog).getByRole("button", { name: "Add seats" }));

    const alert = await within(dialog).findByRole("alert");
    expect(alert.textContent).toBe("You don't manage this event.");
  });

  it("reports a vanished event and refetches the list", async () => {
    writeSession("ORGANIZER");
    vi.mocked(eventsApi.mine)
      .mockResolvedValueOnce(pageOf(makeEvent()))
      .mockResolvedValue(emptyPage());
    vi.mocked(eventsApi.addSeats).mockRejectedValue(
      new ApiError(404, "EVENT_NOT_FOUND", "Event not found"),
    );
    const user = userEvent.setup();
    renderPage();

    const dialog = await openAddSeats(user);
    await user.click(within(dialog).getByRole("button", { name: "Add seats" }));

    expect(await within(dialog).findByRole("alert")).toHaveTextContent(
      "This event no longer exists.",
    );
    await waitFor(() => expect(eventsApi.mine).toHaveBeenCalledTimes(2));
  });
});

async function openDelete(user: ReturnType<typeof userEvent.setup>): Promise<HTMLElement> {
  await screen.findByText("Neon Nights");
  await user.click(screen.getByRole("button", { name: "Delete NEON-2027" }));
  return screen.findByRole("dialog");
}

describe("OrganizerPage — deleting an event", () => {
  it("asks for confirmation first and calls nothing on the way in", async () => {
    writeSession("ORGANIZER");
    vi.mocked(eventsApi.mine).mockResolvedValue(pageOf(makeEvent()));
    const user = userEvent.setup();
    renderPage();

    const dialog = await openDelete(user);

    expect(within(dialog).getByText("Delete Neon Nights? This cannot be undone.")).toBeInTheDocument();
    expect(within(dialog).getByRole("button", { name: "Delete event" })).toBeInTheDocument();
    expect(within(dialog).getByRole("button", { name: "Keep event" })).toBeInTheDocument();
    expect(eventsApi.remove).not.toHaveBeenCalled();
  });

  it("deletes on confirm, confirms the code and drops the row", async () => {
    writeSession("ORGANIZER");
    vi.mocked(eventsApi.mine)
      .mockResolvedValueOnce(pageOf(makeEvent()))
      .mockResolvedValue(emptyPage());
    vi.mocked(eventsApi.remove).mockResolvedValue(undefined);
    const user = userEvent.setup();
    const client = renderPage();
    const invalidate = vi.spyOn(client, "invalidateQueries");

    const dialog = await openDelete(user);
    await user.click(within(dialog).getByRole("button", { name: "Delete event" }));

    expect(eventsApi.remove).toHaveBeenCalledWith("evt_neon");
    expect(await screen.findByRole("status")).toHaveTextContent(
      "Event deleted. NEON-2027",
    );
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ["my-events"] });
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ["events"] });
    expect(await screen.findByText("No events yet.")).toBeInTheDocument();
  });

  it("keeps the event when the confirmation is cancelled", async () => {
    writeSession("ORGANIZER");
    vi.mocked(eventsApi.mine).mockResolvedValue(pageOf(makeEvent()));
    const user = userEvent.setup();
    renderPage();

    const dialog = await openDelete(user);
    await user.click(within(dialog).getByRole("button", { name: "Keep event" }));

    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(eventsApi.remove).not.toHaveBeenCalled();
    expect(screen.getByText("Neon Nights")).toBeInTheDocument();
  });

  it("explains a booked event and leaves the row in place", async () => {
    writeSession("ORGANIZER");
    vi.mocked(eventsApi.mine).mockResolvedValue(pageOf(makeEvent()));
    vi.mocked(eventsApi.remove).mockRejectedValue(
      new ApiError(409, "EVENT_HAS_BOOKINGS", "This event has bookings."),
    );
    const user = userEvent.setup();
    renderPage();

    const dialog = await openDelete(user);
    await user.click(within(dialog).getByRole("button", { name: "Delete event" }));

    const alert = await within(dialog).findByRole("alert");
    expect(alert.textContent).toBe("This event has bookings and cannot be deleted.");
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    expect(screen.getByText("Neon Nights")).toBeInTheDocument();
  });

  it("says you don't manage this event on a 403", async () => {
    writeSession("ORGANIZER");
    vi.mocked(eventsApi.mine).mockResolvedValue(pageOf(makeEvent()));
    vi.mocked(eventsApi.remove).mockRejectedValue(
      new ApiError(403, "FORBIDDEN", "Forbidden"),
    );
    const user = userEvent.setup();
    renderPage();

    const dialog = await openDelete(user);
    await user.click(within(dialog).getByRole("button", { name: "Delete event" }));

    const alert = await within(dialog).findByRole("alert");
    expect(alert.textContent).toBe("You don't manage this event.");
  });

  it("treats a 404 as already deleted and reports success", async () => {
    writeSession("ORGANIZER");
    vi.mocked(eventsApi.mine)
      .mockResolvedValueOnce(pageOf(makeEvent()))
      .mockResolvedValue(emptyPage());
    vi.mocked(eventsApi.remove).mockRejectedValue(
      new ApiError(404, "EVENT_NOT_FOUND", "Event not found"),
    );
    const user = userEvent.setup();
    renderPage();

    const dialog = await openDelete(user);
    await user.click(within(dialog).getByRole("button", { name: "Delete event" }));

    expect(await screen.findByRole("status")).toHaveTextContent(
      "Event deleted. NEON-2027",
    );
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    await waitFor(() => expect(eventsApi.mine).toHaveBeenCalledTimes(2));
    expect(await screen.findByText("No events yet.")).toBeInTheDocument();
  });

  it("disables the destructive button while the delete is in flight", async () => {
    writeSession("ORGANIZER");
    vi.mocked(eventsApi.mine).mockResolvedValue(pageOf(makeEvent()));
    const removal = deferred<void>();
    vi.mocked(eventsApi.remove).mockReturnValue(removal.promise);
    const user = userEvent.setup();
    renderPage();

    const dialog = await openDelete(user);
    await user.click(within(dialog).getByRole("button", { name: "Delete event" }));

    expect(within(dialog).getByRole("button", { name: "Delete event" })).toBeDisabled();

    removal.resolve();
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  });
});
