import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { EventCard } from "./EventCard";
import { makeEvent } from "./testData";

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
