import { useState } from "react";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { DateTimeField } from "./DateTimeField";

/**
 * The forms keep the value in state and hand it back, exactly like the create
 * form's draft, so a picker that forgets half the value shows up here first.
 */
function Harness({
  initialValue,
  onChange,
}: {
  initialValue: string;
  onChange(value: string): void;
}) {
  const [value, setValue] = useState(initialValue);

  return (
    <DateTimeField
      id="starts-at"
      label="Starts at (IST)"
      value={value}
      onChange={(next) => {
        setValue(next);
        onChange(next);
      }}
    />
  );
}

function renderField(overrides: { value?: string } = {}) {
  const onChange = vi.fn();
  const result = render(
    <Harness initialValue={overrides.value ?? ""} onChange={onChange} />,
  );

  return { ...result, onChange };
}

/** The trigger, then the popover it opened. */
async function openPicker(user: ReturnType<typeof userEvent.setup>) {
  await user.click(screen.getByRole("button", { name: "Starts at (IST)" }));
  return screen.getByRole("dialog", { name: "Starts at (IST) picker" });
}

function group(scope: HTMLElement, name: "Hour" | "Minute"): HTMLElement {
  return within(scope).getByRole("group", { name });
}

describe("DateTimeField — the themed date and time picker", () => {
  it("shows the IST wall clock on a field-shaped trigger", () => {
    renderField({ value: "2027-05-01T19:30" });

    const trigger = screen.getByRole("button", { name: "Starts at (IST)" });
    expect(trigger).toHaveClass("field");
    expect(trigger).toHaveAttribute("id", "starts-at");
    expect(trigger).toHaveAttribute("aria-haspopup", "dialog");
    expect(trigger).toHaveTextContent("01 May 2027 · 7:30 PM");
  });

  it("opens on the value's month and marks the chosen day", async () => {
    const user = userEvent.setup();
    renderField({ value: "2027-05-14T19:30" });

    const dialog = await openPicker(user);

    expect(within(dialog).getByText("May 2027")).toBeInTheDocument();
    const grid = within(dialog).getByTestId("datefield-grid");
    expect(within(grid).getByRole("button", { name: "14" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(within(grid).getByRole("button", { name: "15" })).toHaveAttribute(
      "aria-pressed",
      "false",
    );
  });

  it("keeps the time when the day changes, and stays open for the time", async () => {
    const user = userEvent.setup();
    const { onChange } = renderField({ value: "2027-05-14T19:30" });

    const dialog = await openPicker(user);
    await user.click(
      within(within(dialog).getByTestId("datefield-grid")).getByRole("button", { name: "21" }),
    );

    expect(onChange).toHaveBeenCalledExactlyOnceWith("2027-05-21T19:30");
    expect(screen.getByRole("dialog", { name: "Starts at (IST) picker" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Starts at (IST)" })).toHaveTextContent(
      "21 May 2027 · 7:30 PM",
    );
  });

  it("keeps the date and the minute when the hour changes, and vice versa", async () => {
    const user = userEvent.setup();
    const { onChange } = renderField({ value: "2027-05-14T19:30" });

    const dialog = await openPicker(user);
    await user.click(within(group(dialog, "Hour")).getByRole("button", { name: "21" }));
    expect(onChange).toHaveBeenLastCalledWith("2027-05-14T21:30");

    await user.click(within(group(dialog, "Minute")).getByRole("button", { name: "45" }));
    expect(onChange).toHaveBeenLastCalledWith("2027-05-14T21:45");

    expect(screen.getByRole("button", { name: "Starts at (IST)" })).toHaveTextContent(
      "14 May 2027 · 9:45 PM",
    );
  });

  it("preserves a prefilled minute that is off the five-minute grid", async () => {
    const user = userEvent.setup();
    const { onChange } = renderField({ value: "2027-05-14T19:37" });

    expect(screen.getByRole("button", { name: "Starts at (IST)" })).toHaveTextContent(
      "14 May 2027 · 7:37 PM",
    );

    const dialog = await openPicker(user);
    const minutes = group(dialog, "Minute");
    const labels = within(minutes)
      .getAllByRole("button")
      .map((button) => button.textContent);
    // 37 sits between the grid's 35 and 40, so it can be seen and re-chosen.
    expect(labels.slice(labels.indexOf("35"), labels.indexOf("40") + 1)).toEqual([
      "35",
      "37",
      "40",
    ]);
    expect(within(minutes).getByRole("button", { name: "37" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );

    // A day change must not round the minute to the nearest slot.
    await user.click(
      within(within(dialog).getByTestId("datefield-grid")).getByRole("button", { name: "21" }),
    );
    expect(onChange).toHaveBeenCalledExactlyOnceWith("2027-05-21T19:37");
    expect(screen.getByRole("button", { name: "Starts at (IST)" })).toHaveTextContent(
      "21 May 2027 · 7:37 PM",
    );
  });

  it("keeps Field's aria-invalid and aria-describedby on the trigger it clones", () => {
    render(
      <DateTimeField
        id="starts-at"
        label="Starts at (IST)"
        value=""
        onChange={vi.fn()}
        aria-invalid={true}
        aria-describedby="starts-at-error"
      />,
    );

    const trigger = screen.getByRole("button", { name: "Starts at (IST)" });
    expect(trigger).toHaveAttribute("aria-invalid", "true");
    expect(trigger).toHaveAttribute("aria-describedby", "starts-at-error");
  });

  it("closes on Escape and hands focus back to the trigger", async () => {
    const user = userEvent.setup();
    renderField({ value: "2027-05-14T19:30" });

    await openPicker(user);
    await user.keyboard("{Escape}");

    expect(
      screen.queryByRole("dialog", { name: "Starts at (IST) picker" }),
    ).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Starts at (IST)" })).toHaveFocus();
  });

  it("closes when the pointer goes outside", async () => {
    const user = userEvent.setup();
    renderField({ value: "2027-05-14T19:30" });

    await openPicker(user);
    await user.click(document.body);

    expect(
      screen.queryByRole("dialog", { name: "Starts at (IST) picker" }),
    ).not.toBeInTheDocument();
  });
});
