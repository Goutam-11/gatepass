import { ChevronDownIcon, ChevronLeftIcon, ChevronRightIcon } from "../../components/icons";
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

/**
 * The status filter as the prototype's chip-shaped select: the closed control
 * reads `All bookings`, and the three options are the pinned labels. It filters
 * the page already on screen; the paginated query is deliberately untouched.
 */
export function StatusFilter({ value, onChange }: StatusFilterProps) {
  return (
    <span className="relative inline-flex items-center">
      <select
        aria-label="Status"
        value={value}
        onChange={(changeEvent) => {
          const next = STATUS_FILTERS.find((filter) => filter === changeEvent.target.value);
          onChange(next ?? "all");
        }}
        className="chip appearance-none pr-8"
      >
        {STATUS_FILTERS.map((filter) => (
          <option key={filter} value={filter}>
            {STATUS_LABELS[filter]}
          </option>
        ))}
      </select>
      <ChevronDownIcon className="pointer-events-none absolute right-2.5 size-3.5 text-muted" />
    </span>
  );
}
