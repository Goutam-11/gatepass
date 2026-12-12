import { act, fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { EventDto } from "../../api/types";
import { EventSide } from "./EventSide";

const EVENT: EventDto = {
  id: "evt_neon",
  code: "GP-NEON",
  name: "Neon Nights: Synthwave Live",
  venue: "Jawahar Kala Kendra, Jaipur",
  city: "Jaipur",
  category: "concert",
  startsAt: "2099-02-14T13:30:00.000Z",
  pricePaise: 149_900,
  currency: "INR",
  imageUrl: null,
  seatsTotal: 240,
  seatsAvailable: 37,
  organizerId: "usr_organizer",
  createdAt: "2026-12-01T00:00:00.000Z",
  updatedAt: "2026-12-01T00:00:00.000Z",
};

const originalClipboard = Object.getOwnPropertyDescriptor(navigator, "clipboard");

afterEach(() => {
  if (originalClipboard === undefined) {
    delete (navigator as { clipboard?: unknown }).clipboard;
  } else {
    Object.defineProperty(navigator, "clipboard", originalClipboard);
  }
});

function stubClipboard() {
  const writeText = vi.fn().mockResolvedValue(undefined);
  Object.defineProperty(navigator, "clipboard", {
    configurable: true,
    value: { writeText },
  });

  return writeText;
}

function stubOpen() {
  return vi.spyOn(window, "open").mockImplementation(() => null);
}

function shareUrl(open: ReturnType<typeof stubOpen>, call = 0): URL {
  const target = open.mock.calls[call]?.[0];
  return new URL(String(target));
}

describe("EventSide — the share row", () => {
  it("opens WhatsApp with the event name and this page's URL", async () => {
    const user = userEvent.setup();
    const open = stubOpen();
    render(<EventSide event={EVENT} />);

    await user.click(screen.getByRole("button", { name: "WhatsApp" }));

    expect(open).toHaveBeenCalledTimes(1);
    const url = shareUrl(open);
    expect(url.hostname).toBe("wa.me");
    expect(url.searchParams.get("text")).toBe(
      `Neon Nights: Synthwave Live — ${window.location.href}`,
    );
    expect(open).toHaveBeenCalledWith(
      expect.stringContaining(encodeURIComponent(window.location.href)),
      "_blank",
      "noopener,noreferrer",
    );
  });

  it("opens LinkedIn's share-offsite endpoint for this page's URL", async () => {
    const user = userEvent.setup();
    const open = stubOpen();
    render(<EventSide event={EVENT} />);

    await user.click(screen.getByRole("button", { name: "LinkedIn" }));

    const url = shareUrl(open);
    expect(url.hostname).toBe("www.linkedin.com");
    expect(url.pathname).toBe("/sharing/share-offsite/");
    expect(url.searchParams.get("url")).toBe(window.location.href);
    expect(open).toHaveBeenCalledWith(
      expect.stringContaining(encodeURIComponent(window.location.href)),
      "_blank",
      "noopener,noreferrer",
    );
  });

  it("opens X's intent with the event title and this page's URL", async () => {
    const user = userEvent.setup();
    const open = stubOpen();
    render(<EventSide event={EVENT} />);

    await user.click(screen.getByRole("button", { name: "X" }));

    const url = shareUrl(open);
    expect(url.hostname).toBe("x.com");
    expect(url.pathname).toBe("/intent/post");
    expect(url.searchParams.get("text")).toBe("Neon Nights: Synthwave Live");
    expect(url.searchParams.get("url")).toBe(window.location.href);
    expect(open).toHaveBeenCalledWith(
      expect.stringContaining(encodeURIComponent(window.location.href)),
      "_blank",
      "noopener,noreferrer",
    );
  });

  it("gives every share control a real mark, hidden from the accessible name", () => {
    render(<EventSide event={EVENT} />);

    for (const name of ["Copy link", "WhatsApp", "LinkedIn", "X"]) {
      const control = screen.getByRole("button", { name });
      expect(control.querySelector("svg")).not.toBeNull();
      // The label is the accessible name; the glyph is decoration.
      expect(control.querySelector("svg")).toHaveAttribute("aria-hidden", "true");
    }
  });
});

describe("EventSide — copying the link", () => {
  it("writes this page's URL to the clipboard and says so", async () => {
    const user = userEvent.setup();
    const writeText = stubClipboard();
    render(<EventSide event={EVENT} />);

    await user.click(screen.getByRole("button", { name: "Copy link" }));

    expect(writeText).toHaveBeenCalledWith(window.location.href);
    expect(await screen.findByRole("status")).toHaveTextContent("Link copied.");
  });

  it("swaps the copy glyph for a check for a moment, then returns", async () => {
    vi.useFakeTimers();
    try {
      stubClipboard();
      render(<EventSide event={EVENT} />);

      fireEvent.click(screen.getByRole("button", { name: "Copy link" }));
      await act(async () => {
        await Promise.resolve();
      });

      expect(screen.getByTestId("copy-confirmation")).toBeInTheDocument();

      act(() => {
        vi.advanceTimersByTime(1500);
      });

      expect(screen.queryByTestId("copy-confirmation")).not.toBeInTheDocument();
      // The confirmation paragraph is gone too, not just its tick.
      expect(screen.queryByRole("status")).not.toBeInTheDocument();
    } finally {
      vi.useRealTimers();
    }
  });
});

describe("EventSide — the cancellation card", () => {
  it("keeps the cancellation lead and the share note honest", () => {
    render(<EventSide event={EVENT} />);

    expect(screen.getByText("Cancel any time before the event starts")).toBeInTheDocument();
    expect(
      screen.getByText(
        "Planning with friends? One booking can hold up to 10 tickets — book enough for everyone going.",
      ),
    ).toBeInTheDocument();
  });
});
