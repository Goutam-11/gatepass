import { act, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { afterEach, describe, expect, it, vi } from "vitest";
import { DashboardHero } from "./DashboardHero";

function renderHero(cities: readonly string[]) {
  return render(
    <MemoryRouter>
      <DashboardHero cities={cities} />
    </MemoryRouter>,
  );
}

function advance(ms: number): void {
  act(() => {
    vi.advanceTimersByTime(ms);
  });
}

function stubReducedMotion(matches: boolean): void {
  vi.stubGlobal("matchMedia", (query: string) => ({
    matches: matches && query.includes("reduced-motion"),
    media: query,
    onchange: null,
    addListener: vi.fn(),
    removeListener: vi.fn(),
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    dispatchEvent: vi.fn(),
  }));
}

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("DashboardHero — the typed city", () => {
  it("types the city while the accessible name stays put", () => {
    vi.useFakeTimers();
    renderHero(["Jaipur", "Udaipur"]);

    const title = screen.getByRole("heading", {
      level: 1,
      name: "Find your next night out in Jaipur.",
    });
    expect(title).toBeInTheDocument();

    const slot = screen.getByTestId("typewriter");
    expect(slot).toHaveTextContent("");

    advance(70);
    expect(slot).toHaveTextContent("J");

    // The sr-only sentence never follows the animation.
    expect(
      screen.getByRole("heading", {
        level: 1,
        name: "Find your next night out in Jaipur.",
      }),
    ).toBe(title);

    // One act per character: each tick has to commit before the next is scheduled.
    for (let step = 0; step < 5; step += 1) {
      advance(70);
    }
    expect(slot).toHaveTextContent("Jaipur");
  });

  it("reserves the longest city so the headline cannot jump", () => {
    stubReducedMotion(true);
    renderHero(["Jaipur", "Thiruvananthapuram"]);

    const title = screen.getByRole("heading", {
      level: 1,
      name: "Find your next night out in Jaipur.",
    });
    const sizer = screen.getByTestId("headline-sizer");

    expect(title).toContainElement(sizer);
    expect(sizer).toHaveTextContent("Thiruvananthapuram");
    expect(sizer).toHaveClass("invisible");
  });

  it("drops the place entirely when no city has events", () => {
    renderHero([]);

    const title = screen.getByRole("heading", {
      level: 1,
      name: "Find your next night out.",
    });

    expect(title).toBeInTheDocument();
    expect(screen.queryByTestId("typewriter")).not.toBeInTheDocument();
    expect(title.textContent).not.toContain(" in .");
  });

  it("renders a single city statically", () => {
    vi.useFakeTimers();
    renderHero(["Jaipur"]);

    expect(screen.getByTestId("typewriter")).toHaveTextContent("Jaipur");
    expect(vi.getTimerCount()).toBe(0);
  });

  it("renders the first city statically under reduced motion", () => {
    stubReducedMotion(true);
    vi.useFakeTimers();
    renderHero(["Jaipur", "Udaipur"]);

    expect(screen.getByTestId("typewriter")).toHaveTextContent("Jaipur");
    expect(vi.getTimerCount()).toBe(0);
  });
});
