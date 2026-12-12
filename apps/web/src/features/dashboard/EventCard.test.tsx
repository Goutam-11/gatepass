import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { EventDto } from "../../api/types";
import { EventCard } from "./EventCard";

function makeEvent(overrides: Partial<EventDto> = {}): EventDto {
  return {
    id: "evt_neon",
    code: "GP-NEON-NIGHTS",
    name: "Neon Nights: Synthwave Live",
    venue: "Jawahar Kala Kendra, Jaipur",
    category: "concert",
    startsAt: "2027-02-14T13:30:00.000Z",
    pricePaise: 149900,
    currency: "INR",
    imageUrl: null,
    seatsTotal: 240,
    seatsAvailable: 37,
    organizerId: "org_1",
    createdAt: "2026-12-01T00:00:00.000Z",
    updatedAt: "2026-12-01T00:00:00.000Z",
    ...overrides,
  };
}

describe("EventCard — D30 imagery", () => {
  it("uses the category placeholder when imageUrl is absent", () => {
    const { container } = render(<EventCard event={makeEvent()} onBook={vi.fn()} />);

    expect(screen.getByText("Concert")).toBeInTheDocument();
    expect(container.querySelector("img")).toBeNull();
  });

  it("swaps a broken image for the placeholder in the same box", () => {
    const { container } = render(
      <EventCard event={makeEvent({ imageUrl: "https://example.test/broken.jpg" })} onBook={vi.fn()} />,
    );

    const image = container.querySelector("img");
    expect(image).not.toBeNull();
    expect(image?.className).toContain("object-cover");

    fireEvent.error(image as HTMLImageElement);

    expect(screen.getByText("Concert")).toBeInTheDocument();
    expect(container.querySelector("img")).toBeNull();
  });
});
