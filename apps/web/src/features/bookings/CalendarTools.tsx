import { FilterMenu, type FilterMenuOption } from "../../components/FilterMenu";
import { ChevronLeftIcon, ChevronRightIcon } from "../../components/icons";
import {
  addMonths,
  monthLabel,
  STATUS_FILTERS,
  STATUS_LABELS,
  type Month,
  type StatusFilter,
} from "./calendar";

export type MonthNavProps = {
  month: Month;
  onChange(month: Month): void;
};

/**
 * `‹ March 2027 ›`: changing the month only changes what the calendar displays.
 * The label is polite output — a reader hears the new month without the page
 * fetching it again.
 */
export function MonthNav({ month, onChange }: MonthNavProps) {
  return (
    <div className="month-nav" role="group" aria-label="Month">
      <button
        type="button"
        className="icon-btn"
        aria-label="Previous month"
        onClick={() => onChange(addMonths(month, -1))}
      >
        <ChevronLeftIcon className="size-4" />
      </button>

      <span aria-live="polite">{monthLabel(month)}</span>

      <button
        type="button"
        className="icon-btn"
        aria-label="Next month"
        onClick={() => onChange(addMonths(month, 1))}
      >
        <ChevronRightIcon className="size-4" />
      </button>
    </div>
  );
}

export type StatusFilterProps = {
  value: StatusFilter;
  onChange(value: StatusFilter): void;
};

/** The three pinned labels as FilterMenu's options; the order is the copy's. */
const STATUS_OPTIONS: readonly FilterMenuOption[] = STATUS_FILTERS.map((filter) => ({
  value: filter,
  label: STATUS_LABELS[filter],
}));

/**
 * The status filter is the shared `FilterMenu`: the closed chip reads the
 * chosen label (`All bookings` by default) and the list is a themed listbox,
 * not the browser's native popup. It filters the page already on screen; the
 * paginated query is deliberately untouched.
 */
export function StatusFilter({ value, onChange }: StatusFilterProps) {
  return (
    <FilterMenu
      label="Status"
      value={value}
      options={STATUS_OPTIONS}
      onChange={(next) => {
        const filter = STATUS_FILTERS.find((candidate) => candidate === next);
        onChange(filter ?? "all");
      }}
    />
  );
}
