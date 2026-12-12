import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { describe, expect, it, vi } from "vitest";
import { EventCard } from "./EventCard";
import { makeEvent } from "./testData";

/**
 * The card is a ticket: the sleeve (artwork + title + meta) is the link to the
 * event page, so every render needs a router around it.
 */
function renderCard(event = makeEvent()) {
  return render(
    <MemoryRouter>
      <EventCard event={event} onBook={vi.fn()} />
    </MemoryRouter>,
  );
}

describe("EventCard — D30 imagery", () => {
  it("uses the category placeholder when imageUrl is absent", () => {
    const { container } = renderCard();

    expect(screen.getByText("Concert")).toBeInTheDocument();
    expect(container.querySelector("img")).toBeNull();
  });

  it("swaps a broken image for the placeholder in the same box", () => {
    const { container } = renderCard(makeEvent({ imageUrl: "https://example.test/broken.jpg" }));

    const image = container.querySelector("img");
    expect(image).not.toBeNull();
    expect(image?.className).toContain("object-cover");

    fireEvent.error(image as HTMLImageElement);

    expect(screen.getByText("Concert")).toBeInTheDocument();
    expect(container.querySelector("img")).toBeNull();
  });
});

describe("EventCard — the sleeve is the way in", () => {
  it("links the artwork and title to the event page", () => {
    renderCard();

    expect(
      screen.getByRole("link", { name: "Neon Nights: Synthwave Live — view event" }),
    ).toHaveAttribute("href", "/events/evt_neon");
  });
});
