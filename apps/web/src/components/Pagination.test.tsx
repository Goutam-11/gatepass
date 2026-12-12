import { useState } from "react";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { PaginationProps } from "./Pagination";
import { Pagination } from "./Pagination";

/**
 * D28/§7.6: one bar behind both lists. The noun and the page-size label are
 * props because the copy is the only thing the dashboard and My bookings
 * were allowed to say differently.
 */
/**
 * The bar is controlled, so the harness owns the page size: a choice has to
 * come back as a prop change for the trigger to read the new value.
 */
function Harness({ overrides, onPageChange, onPageSizeChange }: {
  overrides: Partial<PaginationProps>;
  onPageChange(page: number): void;
  onPageSizeChange(pageSize: number): void;
}) {
  const [pageSize, setPageSize] = useState(overrides.pageSize ?? 12);

  return (
    <Pagination
      page={1}
      total={30}
      noun="event"
      pageSizeLabel="Page size"
      {...overrides}
      pageSize={pageSize}
      onPageChange={onPageChange}
      onPageSizeChange={(size) => {
        setPageSize(size);
        onPageSizeChange(size);
      }}
    />
  );
}

function renderBar(overrides: Partial<PaginationProps> = {}) {
  const onPageChange = vi.fn();
  const onPageSizeChange = vi.fn();

  const result = render(
    <Harness
      overrides={overrides}
      onPageChange={onPageChange}
      onPageSizeChange={onPageSizeChange}
    />,
  );

  return { ...result, onPageChange, onPageSizeChange };
}

describe("Pagination — one bar for every list", () => {
  it("renders nothing when the list is empty", () => {
    const { container } = renderBar({ total: 0 });

    expect(container).toBeEmptyDOMElement();
  });

  it("says one event, not one events", () => {
    renderBar({ total: 1 });

    expect(screen.getByText("Showing 1–1 of 1 event")).toBeInTheDocument();
  });

  it("summarises a full window with the plural noun", () => {
    renderBar({ total: 30, pageSize: 30 });

    expect(screen.getByText("Showing 1–30 of 30 events")).toBeInTheDocument();
  });

  it("disables Prev on the first page and pages forward", async () => {
    const user = userEvent.setup();
    const { onPageChange } = renderBar({ page: 1, pageSize: 12, total: 30 });

    expect(screen.getByText("Showing 1–12 of 30 events")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Prev" })).toBeDisabled();

    await user.click(screen.getByRole("button", { name: "Next" }));

    expect(onPageChange).toHaveBeenCalledExactlyOnceWith(2);
  });

  it("disables Next on the last page and pages back", async () => {
    const user = userEvent.setup();
    const { onPageChange } = renderBar({ page: 3, pageSize: 12, total: 30 });

    expect(screen.getByText("Showing 25–30 of 30 events")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Next" })).toBeDisabled();

    await user.click(screen.getByRole("button", { name: "Prev" }));

    expect(onPageChange).toHaveBeenCalledExactlyOnceWith(2);
  });

  it("labels the page-size control with the caller's copy and offers 12, 24, 48", async () => {
    const user = userEvent.setup();
    const { onPageSizeChange } = renderBar({ pageSizeLabel: "Page size" });

    const trigger = screen.getByRole("button", { name: "Page size" });
    expect(trigger).toHaveTextContent("12");
    expect(trigger).toHaveAttribute("aria-haspopup", "listbox");

    await user.click(trigger);

    const listbox = screen.getByRole("listbox", { name: "Page size" });
    expect(within(listbox).getAllByRole("option").map((option) => option.textContent)).toEqual([
      "12",
      "24",
      "48",
    ]);

    await user.click(within(listbox).getByRole("option", { name: "24" }));

    expect(onPageSizeChange).toHaveBeenCalledExactlyOnceWith(24);
    expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
    // The choice comes back as a prop, exactly as the URL-driven page does it.
    expect(screen.getByRole("button", { name: "Page size" })).toHaveTextContent("24");
  });

  it("takes the booking noun and label for My bookings", () => {
    renderBar({ noun: "booking", pageSizeLabel: "Bookings per page", total: 1 });

    expect(screen.getByText("Showing 1–1 of 1 booking")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Bookings per page" })).toHaveTextContent("12");
  });
});
