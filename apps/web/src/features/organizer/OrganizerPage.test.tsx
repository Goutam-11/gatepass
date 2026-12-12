import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError } from "../../api/client";
import { authApi, eventsApi } from "../../api/gateway";
import type { AuthResponse, EventDto, Page, Role } from "../../api/types";
import { AuthProvider } from "../../auth/AuthContext";
import { OrganizerPage } from "../../routes/OrganizerPage";

/**
 * Stubs only: the gateway is the seam, so no test reaches `fetch`. The session
 * is pre-written into localStorage with the exact key and shape `AuthContext`
 * reads, which is how a reloaded tab looks.
 */
vi.mock("../../api/gateway", () => ({
  authApi: { becomeOrganizer: vi.fn(), login: vi.fn(), register: vi.fn() },
  eventsApi: { book: vi.fn(), create: vi.fn(), list: vi.fn(), mine: vi.fn() },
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

/**
 * Text fields go through userEvent, while the number and datetime-local fields
 * use `fireEvent.change`: jsdom rejects the intermediate values userEvent types
 * one character at a time ("1499." is not a number), so a keystroke-driven
 * fill would silently drop digits.
 */
async function fillCreateForm(user: ReturnType<typeof userEvent.setup>): Promise<void> {
  const { getByLabelText } = screen;

  await user.type(getByLabelText("Code"), "neon-2027");
  await user.type(getByLabelText("Name"), "Neon Nights");
  await user.type(getByLabelText("Venue"), "Jawahar Kala Kendra");
  await user.selectOptions(getByLabelText("Category"), "concert");
  fireEvent.change(getByLabelText("Starts at (IST)"), {
    target: { value: "2027-05-01T19:00" },
  });
  fireEvent.change(getByLabelText("Price per ticket (₹)"), {
    target: { value: "1499.50" },
  });
  fireEvent.change(getByLabelText("Seats total"), { target: { value: "240" } });
}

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
      startsAt: "2027-05-01T13:30:00.000Z",
      pricePaise: 149_950,
      seatsTotal: 240,
      imageUrl: null,
    });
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
