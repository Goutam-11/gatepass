import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { FilterMenu, type FilterMenuOption } from "./FilterMenu";

/** The dashboard's four price bands, as the organizer console would pass them too. */
const OPTIONS: readonly FilterMenuOption[] = [
  { value: "any", label: "Any price" },
  { value: "under-1000", label: "Under ₹1,000" },
  { value: "1000-2500", label: "₹1,000–₹2,500" },
  { value: "above-2500", label: "Above ₹2,500" },
];

function renderMenu(overrides: { value?: string; options?: readonly FilterMenuOption[] } = {}) {
  const onChange = vi.fn();
  const result = render(
    <FilterMenu
      label="Price"
      value={overrides.value ?? "any"}
      options={overrides.options ?? OPTIONS}
      onChange={onChange}
    />,
  );

  return { ...result, onChange };
}

describe("FilterMenu — the chip-shaped listbox", () => {
  it("opens a listbox that marks the current option", async () => {
    const user = userEvent.setup();
    renderMenu();

    const trigger = screen.getByRole("button", { name: "Price" });
    expect(trigger).toHaveTextContent("Any price");
    expect(trigger).toHaveAttribute("aria-expanded", "false");

    await user.click(trigger);

    expect(trigger).toHaveAttribute("aria-expanded", "true");
    const listbox = screen.getByRole("listbox", { name: "Price" });
    expect(within(listbox).getAllByRole("option")).toHaveLength(4);
    expect(within(listbox).getByRole("option", { name: "Any price" })).toHaveAttribute(
      "aria-selected",
      "true",
    );
    expect(within(listbox).getByRole("option", { name: "Under ₹1,000" })).toHaveAttribute(
      "aria-selected",
      "false",
    );
  });

  it("reports the choice, closes and returns focus to the trigger", async () => {
    const user = userEvent.setup();
    const { onChange } = renderMenu();

    const trigger = screen.getByRole("button", { name: "Price" });
    await user.click(trigger);
    await user.click(screen.getByRole("option", { name: "Under ₹1,000" }));

    expect(onChange).toHaveBeenCalledExactlyOnceWith("under-1000");
    expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
    expect(trigger).toHaveFocus();
  });

  it("moves the active option with the arrow keys and selects it with Enter", async () => {
    const user = userEvent.setup();
    const { onChange } = renderMenu();

    await user.click(screen.getByRole("button", { name: "Price" }));

    const current = screen.getByRole("option", { name: "Any price" });
    expect(current).toHaveAttribute("data-active", "true");

    await user.keyboard("{ArrowDown}");

    const next = screen.getByRole("option", { name: "Under ₹1,000" });
    expect(next).toHaveAttribute("data-active", "true");
    expect(current).toHaveAttribute("data-active", "false");
    expect(screen.getByRole("listbox", { name: "Price" })).toHaveAttribute(
      "aria-activedescendant",
      next.id,
    );

    await user.keyboard("{Enter}");

    expect(onChange).toHaveBeenCalledExactlyOnceWith("under-1000");
    expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
  });

  it("wraps the active option upwards", async () => {
    const user = userEvent.setup();
    renderMenu();

    await user.click(screen.getByRole("button", { name: "Price" }));
    await user.keyboard("{ArrowUp}");

    expect(screen.getByRole("option", { name: "Above ₹2,500" })).toHaveAttribute(
      "data-active",
      "true",
    );
  });

  it("closes on Escape and hands focus back to the trigger", async () => {
    const user = userEvent.setup();
    renderMenu();

    const trigger = screen.getByRole("button", { name: "Price" });
    await user.click(trigger);
    await user.keyboard("{Escape}");

    expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
    expect(trigger).toHaveFocus();
  });

  it("closes when the pointer goes outside", async () => {
    const user = userEvent.setup();
    renderMenu();

    await user.click(screen.getByRole("button", { name: "Price" }));
    expect(screen.getByRole("listbox")).toBeInTheDocument();

    await user.click(document.body);

    expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
  });
});
