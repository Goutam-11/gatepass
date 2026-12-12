import { useRef, useState } from "react";
import { MemoryRouter } from "react-router";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { AuthProvider } from "../auth/AuthContext";
import { MobileMenu } from "./MobileMenu";

/**
 * The mobile menu is the whole navigation on a phone, so it has to behave like
 * a dialog: focus moves in, the page behind cannot scroll, Escape and the Close
 * button both dismiss it, and the Menu button gets focus back. The harness
 * mirrors the contract AppLayout gives the menu (aria-expanded / aria-controls).
 */
function Harness({ onClose }: { onClose: () => void }) {
  const [open, setOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);

  return (
    <AuthProvider>
      <button
        ref={triggerRef}
        type="button"
        aria-expanded={open}
        aria-controls={open ? "mobile-menu" : undefined}
        onClick={() => setOpen(true)}
      >
        Menu
      </button>
      <MobileMenu
        open={open}
        triggerRef={triggerRef}
        onClose={() => {
          onClose();
          setOpen(false);
        }}
      />
    </AuthProvider>
  );
}

function renderMenu(onClose: () => void = vi.fn()) {
  const user = userEvent.setup();

  render(
    <MemoryRouter>
      <Harness onClose={onClose} />
    </MemoryRouter>,
  );

  return { user };
}

describe("MobileMenu — the phone navigation", () => {
  it("renders nothing until it is opened", () => {
    render(
      <MemoryRouter>
        <Harness onClose={vi.fn()} />
      </MemoryRouter>,
    );

    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("opens a full-page menu and moves focus inside it", async () => {
    const { user } = renderMenu();
    const trigger = screen.getByRole("button", { name: "Menu" });

    expect(trigger).toHaveAttribute("aria-expanded", "false");

    await user.click(trigger);

    const menu = screen.getByRole("dialog", { name: "Main menu" });

    expect(menu).toHaveAttribute("aria-modal", "true");
    expect(trigger).toHaveAttribute("aria-expanded", "true");
    expect(trigger).toHaveAttribute("aria-controls", "mobile-menu");
    expect(menu).toContainElement(document.activeElement as HTMLElement);
    expect(screen.getByRole("button", { name: "Close menu" })).toHaveFocus();
  });

  it("lists the three destinations, numbered like the printed programme", async () => {
    const { user } = renderMenu();

    await user.click(screen.getByRole("button", { name: "Menu" }));

    for (const [number, label] of [
      ["01", "Events"],
      ["02", "My bookings"],
      ["03", "Organizer"],
    ] as const) {
      const link = screen.getByRole("link", { name: new RegExp(label) });

      expect(link).toHaveTextContent(number);
    }
  });

  it("closes on Escape and returns focus to the Menu button", async () => {
    const { user } = renderMenu();
    const trigger = screen.getByRole("button", { name: "Menu" });

    await user.click(trigger);
    await user.keyboard("{Escape}");

    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(trigger).toHaveFocus();
    expect(trigger).toHaveAttribute("aria-expanded", "false");
  });

  it("closes on the Close button and returns focus to the Menu button", async () => {
    const { user } = renderMenu();
    const trigger = screen.getByRole("button", { name: "Menu" });

    await user.click(trigger);
    await user.click(screen.getByRole("button", { name: "Close menu" }));

    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(trigger).toHaveFocus();
  });

  it("locks body scroll while it is open and releases it on close", async () => {
    const { user } = renderMenu();
    const trigger = screen.getByRole("button", { name: "Menu" });

    await user.click(trigger);
    expect(document.body.style.overflow).toBe("hidden");

    await user.keyboard("{Escape}");
    await waitFor(() => expect(document.body.style.overflow).toBe(""));
  });

  it("closes itself when a destination is chosen", async () => {
    const onClose = vi.fn();
    const { user } = renderMenu(onClose);

    await user.click(screen.getByRole("button", { name: "Menu" }));
    await user.click(screen.getByRole("link", { name: /My bookings/ }));

    expect(onClose).toHaveBeenCalledOnce();
  });

  it("keeps focus inside the panel when Tab reaches the last control", async () => {
    const { user } = renderMenu();

    await user.click(screen.getByRole("button", { name: "Menu" }));

    const menu = screen.getByRole("dialog", { name: "Main menu" });
    const focusables = Array.from(
      menu.querySelectorAll<HTMLElement>("a[href], button:not([disabled])"),
    );
    const last = focusables[focusables.length - 1] as HTMLElement;

    last.focus();
    await user.tab();

    expect(menu).toContainElement(document.activeElement as HTMLElement);
  });
});
