import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError } from "../api/client";
import type { EventDto, Page } from "../api/types";
import { AuthProvider } from "../auth/AuthContext";
import { formatINR, formatIST } from "../lib/format";
import { EventPage } from "./EventPage";

/**
 * The page's two reads are the seam: `eventsApi.get` for the event and
 * `eventsApi.list` for "More this season". `hoisted` lets the module factory
 * close over them before the module graph loads.
 */
const { getMock, listMock } = vi.hoisted(() => ({
  getMock: vi.fn<(id: string) => Promise<EventDto>>(),
  listMock: vi.fn<() => Promise<Page<EventDto>>>(),
}));

vi.mock("../api/gateway", () => ({
  eventsApi: { get: getMock, list: listMock },
  authApi: { register: vi.fn(), login: vi.fn(), becomeOrganizer: vi.fn() },
}));

const FUTURE = "2099-02-14T13:30:00.000Z";

function makeEvent(overrides: Partial<EventDto> = {}): EventDto {
  return {
    id: "evt_neon",
    code: "GP-NEON",
    name: "Neon Nights: Synthwave Live",
    venue: "Jawahar Kala Kendra, Jaipur",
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

function makeOther(id: string, name: string): EventDto {
  return makeEvent({ id, code: `GP-${id.toUpperCase()}`, name, seatsAvailable: 20 });
}

function makePage(data: EventDto[]): Page<EventDto> {
  return { data, meta: { page: 1, pageSize: 6, total: data.length } };
}

function renderEventPage(entry = "/events/evt_neon") {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });

  return render(
    <QueryClientProvider client={client}>
      <AuthProvider>
        <MemoryRouter initialEntries={[entry]}>
          <Routes>
            <Route path="/events/:id" element={<EventPage />} />
            <Route path="/" element={<div>events index</div>} />
          </Routes>
        </MemoryRouter>
      </AuthProvider>
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  getMock.mockReset();
  listMock.mockReset();
  getMock.mockResolvedValue(makeEvent());
  listMock.mockResolvedValue(
    makePage([
      makeEvent(),
      makeOther("evt_derby", "Rajasthan Derby"),
      makeOther("evt_kathak", "Rangoli: A Kathak Evening"),
      makeOther("evt_lit", "Pink City Lit Fest"),
    ]),
  );
});

describe("EventPage — reading the event", () => {
  it("reads the event in the URL by id and paints a skeleton while it loads", async () => {
    let resolveEvent: (event: EventDto) => void = () => {};
    getMock.mockReturnValue(
      new Promise<EventDto>((resolve) => {
        resolveEvent = resolve;
      }),
    );
    renderEventPage();

    expect(getMock).toHaveBeenCalledWith("evt_neon");
    expect(screen.getByTestId("event-page-skeleton")).toBeInTheDocument();

    resolveEvent(makeEvent());

    expect(
      await screen.findByRole("heading", {
        level: 1,
        name: "Neon Nights: Synthwave Live",
      }),
    ).toBeInTheDocument();
    expect(screen.queryByTestId("event-page-skeleton")).not.toBeInTheDocument();
  });

  it("shows the category and code eyebrow, the IST start and the venue", async () => {
    renderEventPage();

    await screen.findByRole("heading", { level: 1, name: "Neon Nights: Synthwave Live" });

    expect(screen.getByText("Concert · GP-NEON")).toBeInTheDocument();
    expect(screen.getByText(formatIST(FUTURE))).toBeInTheDocument();

    const meta = screen.getByText(formatIST(FUTURE)).closest(".event-meta");
    expect(meta).not.toBeNull();
    expect(within(meta as HTMLElement).getByText("Jawahar Kala Kendra, Jaipur")).toBeInTheDocument();
  });

  it("does not invent a doors time the DTO does not carry", async () => {
    renderEventPage();

    await screen.findByRole("heading", { level: 1, name: "Neon Nights: Synthwave Live" });

    expect(screen.queryByText(/doors/i)).not.toBeInTheDocument();
  });

  it("derives the prose and the two info cards from the event it has", async () => {
    renderEventPage();

    await screen.findByRole("heading", { level: 1, name: "Neon Nights: Synthwave Live" });

    const prose = document.querySelector(".prose");
    expect(prose).not.toBeNull();
    expect(prose).toHaveTextContent("Neon Nights: Synthwave Live");
    expect(prose).toHaveTextContent("Jawahar Kala Kendra, Jaipur");
    expect(prose).toHaveTextContent("37 of 240 seats are left");

    const included = screen
      .getByRole("heading", { level: 3, name: "What's included" })
      .closest(".info-card") as HTMLElement;
    const goodToKnow = screen
      .getByRole("heading", { level: 3, name: "Good to know" })
      .closest(".info-card") as HTMLElement;

    expect(within(included).getByText("Instant confirmation")).toBeInTheDocument();
    expect(
      within(goodToKnow).getByText("Free cancellation before the event starts"),
    ).toBeInTheDocument();
  });

  it("names the organiser with a neutral label instead of inventing one", async () => {
    renderEventPage();

    await screen.findByRole("heading", { level: 1, name: "Neon Nights: Synthwave Live" });

    expect(screen.getByText("Event organiser")).toBeInTheDocument();
    expect(screen.getByText("Listed and sold through Gatepass")).toBeInTheDocument();
  });

  it("carries the booking panel and its price", async () => {
    renderEventPage();

    await screen.findByRole("heading", { level: 1, name: "Neon Nights: Synthwave Live" });

    expect(screen.getByRole("button", { name: "Confirm booking" })).toBeEnabled();
    expect(screen.getByText(`${formatINR(149_900)} each · up to 10 per booking`)).toBeInTheDocument();
  });
});

describe("EventPage — the venue map", () => {
  it("embeds the map with the venue in its src and title, and keeps the escape hatch", async () => {
    renderEventPage();

    await screen.findByRole("heading", { level: 1, name: "Neon Nights: Synthwave Live" });

    const map = screen.getByTitle("Map of Jawahar Kala Kendra, Jaipur");
    expect(map.tagName).toBe("IFRAME");
    expect(map).toHaveAttribute(
      "src",
      `https://maps.google.com/maps?q=${encodeURIComponent("Jawahar Kala Kendra, Jaipur")}&z=15&output=embed`,
    );
    expect(map).toHaveAttribute("loading", "lazy");

    expect(screen.getByText("Maps loads from Google.")).toBeInTheDocument();

    const escape = screen.getByRole("link", { name: "Open in Maps" });
    expect(escape).toHaveAttribute(
      "href",
      `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent("Jawahar Kala Kendra, Jaipur")}`,
    );
    expect(escape.querySelector("svg")).not.toBeNull();
  });
});

describe("EventPage — more this season", () => {
  it("asks the same list call for six events and links three others", async () => {
    renderEventPage();

    await screen.findByRole("heading", { level: 1, name: "Neon Nights: Synthwave Live" });

    expect(listMock).toHaveBeenCalledWith({ pageSize: 6 });

    await screen.findByText("Rajasthan Derby");

    const related = screen.getByRole("heading", { level: 3, name: "More this season" })
      .closest(".related") as HTMLElement;
    const links = within(related).getAllByRole("link");

    // The event being read is never suggested back to the reader.
    expect(within(related).queryByText("Neon Nights: Synthwave Live")).not.toBeInTheDocument();
    expect(within(related).getByText("Rajasthan Derby")).toBeInTheDocument();
    expect(within(related).getByText("Rangoli: A Kathak Evening")).toBeInTheDocument();
    expect(within(related).getByText("Pink City Lit Fest")).toBeInTheDocument();
    expect(within(related).getByRole("link", { name: "See all 4 events →" })).toHaveAttribute(
      "href",
      "/",
    );
    expect(links.map((link) => link.getAttribute("href"))).toEqual([
      "/",
      "/events/evt_derby",
      "/events/evt_kathak",
      "/events/evt_lit",
    ]);
  });
});

describe("EventPage — states", () => {
  it("treats a 404 as not found, with no retry", async () => {
    getMock.mockRejectedValue(new ApiError(404, "NOT_FOUND", "No such event."));
    renderEventPage();

    expect(await screen.findByText("This event does not exist.")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Back to events" })).toHaveAttribute("href", "/");
    expect(screen.queryByRole("button", { name: "Retry" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Confirm booking" })).not.toBeInTheDocument();
  });

  it("treats any 404 as not found, whatever the error code says", async () => {
    getMock.mockRejectedValue(new ApiError(404, "SOMETHING_ELSE", "Not here."));
    renderEventPage();

    expect(await screen.findByText("This event does not exist.")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Retry" })).not.toBeInTheDocument();
  });

  it("retries any other failure and paints the event when the retry answers", async () => {
    const user = userEvent.setup();
    getMock.mockRejectedValueOnce(new ApiError(500, "INTERNAL", "connect ECONNREFUSED"));
    renderEventPage();

    expect(await screen.findByText("We couldn't load this event.")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Retry" }));

    expect(
      await screen.findByRole("heading", { level: 1, name: "Neon Nights: Synthwave Live" }),
    ).toBeInTheDocument();
  });
});
