import { useState } from "react";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { DateField } from "./DateField";

/**
 * DateField is controlled, like every form control in the app, so the harness
 * holds the value the dashboard would hold and the chip reads it back.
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
    <DateField
      label="From"
      ariaLabel="From date"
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

async function openCalendar(user: ReturnType<typeof userEvent.setup>) {
  await user.click(screen.getByRole("button", { name: "From date" }));
  return screen.getByRole("dialog");
}

describe("DateField — the themed month calendar", () => {
  it("opens a Monday-first grid on the value's month and marks the day", async () => {
    const user = userEvent.setup();
    renderField({ value: "2027-06-10" });

    const dialog = await openCalendar(user);

    expect(within(dialog).getByText("June 2027")).toBeInTheDocument();
    expect(screen.getByTestId("datefield-weekdays")).toHaveTextContent("MonTueWedThuFriSatSun");

    // 1 June 2027 is a Tuesday, so the Monday-first grid starts on 31 May.
    const grid = screen.getByTestId("datefield-grid");
    const days = within(grid).getAllByRole("button");
    expect(days[0]).toHaveTextContent("31");
    expect(within(grid).getByRole("button", { name: "10" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(within(grid).getByRole("button", { name: "11" })).toHaveAttribute(
      "aria-pressed",
      "false",
    );
  });

  it("writes the chosen day as YYYY-MM-DD, closes and returns focus", async () => {
    const user = userEvent.setup();
    const { onChange } = renderField({ value: "2027-02-14" });

    const trigger = screen.getByRole("button", { name: "From date" });
    await openCalendar(user);
    await user.click(screen.getByRole("button", { name: "20" }));

    expect(onChange).toHaveBeenCalledExactlyOnceWith("2027-02-20");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(trigger).toHaveFocus();
    expect(trigger).toHaveTextContent("From · 20 Feb");
  });

  it("clears the date and closes", async () => {
    const user = userEvent.setup();
    const { onChange } = renderField({ value: "2027-02-14" });

    await openCalendar(user);
    await user.click(screen.getByRole("button", { name: "Clear" }));

    expect(onChange).toHaveBeenCalledExactlyOnceWith("");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("moves the displayed month without changing the value", async () => {
    const user = userEvent.setup();
    const { onChange } = renderField({ value: "2027-02-14" });

    await openCalendar(user);
    await user.click(screen.getByRole("button", { name: "Next month" }));
    expect(screen.getByText("March 2027")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Previous month" }));
    await user.click(screen.getByRole("button", { name: "Previous month" }));
    expect(screen.getByText("January 2027")).toBeInTheDocument();
    expect(onChange).not.toHaveBeenCalled();
  });

  it("closes on Escape and hands focus back to the trigger", async () => {
    const user = userEvent.setup();
    renderField();

    const trigger = screen.getByRole("button", { name: "From date" });
    await openCalendar(user);
    await user.keyboard("{Escape}");

    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(trigger).toHaveFocus();
  });

  it("closes when the pointer goes outside", async () => {
    const user = userEvent.setup();
    renderField();

    await openCalendar(user);
    expect(screen.getByRole("dialog")).toBeInTheDocument();

    await user.click(document.body);

    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });
});
