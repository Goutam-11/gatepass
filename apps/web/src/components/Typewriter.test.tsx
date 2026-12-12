import { act, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Typewriter } from "./Typewriter";

/**
 * The rhythm is the spec: ~70ms per typed character, a ~1.8s hold, ~40ms per
 * deleted character, then the next word. Fake timers make it exact.
 */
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

describe("Typewriter — one word at a time", () => {
  it("types, holds, deletes and advances", () => {
    vi.useFakeTimers();
    render(<Typewriter words={["Jai", "Pune"]} />);

    const slot = screen.getByTestId("typewriter");
    expect(slot).toHaveTextContent("");
    expect(slot).toHaveAttribute("aria-hidden", "true");

    advance(70);
    expect(slot).toHaveTextContent("J");
    advance(70);
    expect(slot).toHaveTextContent("Ja");
    advance(70);
    expect(slot).toHaveTextContent("Jai");

    // Hold the whole word, then delete at 40ms/char.
    advance(1800);
    expect(slot).toHaveTextContent("Jai");
    advance(40);
    expect(slot).toHaveTextContent("Ja");
    advance(40);
    expect(slot).toHaveTextContent("J");
    advance(40);
    expect(slot).toHaveTextContent("");

    // The empty word advances the index, then the next word starts typing.
    advance(70);
    advance(70);
    expect(slot).toHaveTextContent("P");
    advance(70);
    expect(slot).toHaveTextContent("Pu");
  });

  it("renders a single word statically and never starts a timer", () => {
    vi.useFakeTimers();
    render(<Typewriter words={["Jaipur"]} />);

    expect(screen.getByTestId("typewriter")).toHaveTextContent("Jaipur");
    expect(vi.getTimerCount()).toBe(0);

    advance(5000);
    expect(screen.getByTestId("typewriter")).toHaveTextContent("Jaipur");
  });

  it("renders the first word statically under reduced motion", () => {
    stubReducedMotion(true);
    vi.useFakeTimers();
    render(<Typewriter words={["Jaipur", "Udaipur"]} />);

    expect(screen.getByTestId("typewriter")).toHaveTextContent("Jaipur");
    expect(vi.getTimerCount()).toBe(0);

    advance(5000);
    expect(screen.getByTestId("typewriter")).toHaveTextContent("Jaipur");
  });

  it("clears its timer when unmounted", () => {
    vi.useFakeTimers();
    const { unmount } = render(<Typewriter words={["Jai", "Pune"]} />);

    advance(70);
    expect(vi.getTimerCount()).toBeGreaterThan(0);

    unmount();

    expect(vi.getTimerCount()).toBe(0);
  });
});
