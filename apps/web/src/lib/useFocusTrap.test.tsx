import { fireEvent, render, screen } from "@testing-library/react";
import { useRef } from "react";
import { describe, expect, it } from "vitest";
import { useFocusTrap } from "./useFocusTrap";

/** A dialog between two controls, so "outside" is the page behind it. */
function Probe({ open = true }: { open?: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  useFocusTrap(ref, open);

  return (
    <div>
      <button type="button">outside</button>
      {open ? (
        <div ref={ref} role="dialog" aria-modal="true" aria-label="Booking">
          <button type="button">first</button>
          <button type="button">last</button>
        </div>
      ) : null}
    </div>
  );
}

/** Same dialog, but it names the control it opens on. */
function ProbeWithPreferred() {
  const ref = useRef<HTMLDivElement>(null);
  const preferred = useRef<HTMLButtonElement>(null);
  useFocusTrap(ref, true, preferred);

  return (
    <div>
      <div ref={ref} role="dialog" aria-modal="true" aria-label="Delete">
        <button type="button">first</button>
        <button ref={preferred} type="button">last</button>
      </div>
    </div>
  );
}

describe("useFocusTrap — Phase 8 QA P3, the dialog is a keyboard island", () => {
  it("moves focus to the first control inside when the dialog opens", () => {
    render(<Probe />);

    expect(screen.getByRole("button", { name: "first" })).toHaveFocus();
  });

  it("wraps Tab from the last control back to the first", () => {
    render(<Probe />);
    screen.getByRole("button", { name: "last" }).focus();

    fireEvent.keyDown(document.activeElement as HTMLElement, { key: "Tab" });

    expect(screen.getByRole("button", { name: "first" })).toHaveFocus();
  });

  it("wraps Shift+Tab from the first control to the last", () => {
    render(<Probe />);

    fireEvent.keyDown(document.activeElement as HTMLElement, { key: "Tab", shiftKey: true });

    expect(screen.getByRole("button", { name: "last" })).toHaveFocus();
  });

  it("opens on the preferred control when one is given", () => {
    render(<ProbeWithPreferred />);

    expect(screen.getByRole("button", { name: "last" })).toHaveFocus();
  });

  it("returns focus to the control that opened the dialog when it unmounts", () => {
    const { rerender } = render(<Probe open={false} />);
    const opener = screen.getByRole("button", { name: "outside" });
    opener.focus();

    rerender(<Probe />);
    expect(screen.getByRole("button", { name: "first" })).toHaveFocus();

    rerender(<Probe open={false} />);
    expect(opener).toHaveFocus();
  });
});
