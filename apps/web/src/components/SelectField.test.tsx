import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { SelectField, type SelectOption } from "./SelectField";

/** The organizer form's category list — a form field, not a toolbar chip. */
const OPTIONS: readonly SelectOption[] = [
  { value: "concert", label: "Concert" },
  { value: "conference", label: "Conference" },
  { value: "sports", label: "Sports" },
];

function renderField(overrides: { value?: string } = {}) {
  const onChange = vi.fn();
  const result = render(
    <SelectField
      id="category"
      label="Category"
      value={overrides.value ?? "concert"}
      options={OPTIONS}
      onChange={onChange}
    />,
  );

  return { ...result, onChange };
}

describe("SelectField — the field-shaped listbox", () => {
  it("is a button carrying the field skin, the id and the current label", () => {
    renderField();

    const trigger = screen.getByRole("button", { name: "Category" });
    expect(trigger).toHaveClass("field");
    expect(trigger).toHaveAttribute("id", "category");
    expect(trigger).toHaveAttribute("aria-haspopup", "listbox");
    expect(trigger).toHaveAttribute("aria-expanded", "false");
    expect(trigger).toHaveTextContent("Concert");
  });

  it("opens a listbox that marks the current option and reports the choice", async () => {
    const user = userEvent.setup();
    const { onChange } = renderField();

    const trigger = screen.getByRole("button", { name: "Category" });
    await user.click(trigger);

    expect(trigger).toHaveAttribute("aria-expanded", "true");
    const listbox = screen.getByRole("listbox", { name: "Category" });
    expect(within(listbox).getAllByRole("option").map((option) => option.textContent)).toEqual([
      "Concert",
      "Conference",
      "Sports",
    ]);
    expect(within(listbox).getByRole("option", { name: "Concert" })).toHaveAttribute(
      "aria-selected",
      "true",
    );
    expect(within(listbox).getByRole("option", { name: "Sports" })).toHaveAttribute(
      "aria-selected",
      "false",
    );

    await user.click(within(listbox).getByRole("option", { name: "Sports" }));

    expect(onChange).toHaveBeenCalledExactlyOnceWith("sports");
    expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
    expect(trigger).toHaveFocus();
  });

  it("keeps Field's aria-invalid and aria-describedby on the trigger it clones", () => {
    render(
      <SelectField
        id="category"
        label="Category"
        value="concert"
        options={OPTIONS}
        onChange={vi.fn()}
        aria-invalid={true}
        aria-describedby="category-error"
      />,
    );

    const trigger = screen.getByRole("button", { name: "Category" });
    expect(trigger).toHaveAttribute("aria-invalid", "true");
    expect(trigger).toHaveAttribute("aria-describedby", "category-error");
  });

  it("moves the active option with the arrow keys and chooses it with Enter", async () => {
    const user = userEvent.setup();
    const { onChange } = renderField();

    await user.click(screen.getByRole("button", { name: "Category" }));
    expect(screen.getByRole("option", { name: "Concert" })).toHaveAttribute(
      "data-active",
      "true",
    );

    await user.keyboard("{ArrowDown}");

    const next = screen.getByRole("option", { name: "Conference" });
    expect(next).toHaveAttribute("data-active", "true");
    expect(screen.getByRole("option", { name: "Concert" })).toHaveAttribute(
      "data-active",
      "false",
    );
    expect(screen.getByRole("listbox", { name: "Category" })).toHaveAttribute(
      "aria-activedescendant",
      next.id,
    );

    await user.keyboard("{Enter}");

    expect(onChange).toHaveBeenCalledExactlyOnceWith("conference");
    expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
  });

  it("closes on Escape and hands focus back to the trigger", async () => {
    const user = userEvent.setup();
    renderField();

    const trigger = screen.getByRole("button", { name: "Category" });
    await user.click(trigger);
    await user.keyboard("{Escape}");

    expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
    expect(trigger).toHaveFocus();
  });

  it("closes when the pointer goes outside", async () => {
    const user = userEvent.setup();
    renderField();

    await user.click(screen.getByRole("button", { name: "Category" }));
    expect(screen.getByRole("listbox")).toBeInTheDocument();

    await user.click(document.body);

    expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
  });
});
