import {
  addMonths,
  buildMonthGrid,
  monthLabel,
  todayKey,
  WEEKDAYS,
  type CalendarCell,
  type Month,
} from "../features/bookings/calendar";
import { ChevronLeftIcon, ChevronRightIcon } from "./icons";

export type MonthCalendarProps = {
  /** `YYYY-MM-DD`, or "" for "no day chosen". */
  value: string;
  /** The month the grid shows. */
  month: Month;
  onMonthChange(month: Month): void;
  /** The day the organizer pressed, as `YYYY-MM-DD`. */
  onPick(day: string): void;
  /** Today's key, so a deterministic test can pin the ring. */
  today?: string;
};

function dayClass(cell: CalendarCell, selected: boolean): string {
  if (selected) {
    return "grid size-8 place-items-center rounded-[0.4375rem] bg-ink text-[0.72rem] font-semibold text-canvas tabular";
  }
  if (!cell.inMonth) {
    return "grid size-8 place-items-center rounded-[0.4375rem] text-[0.72rem] text-muted/45 tabular hover:bg-surface-2";
  }

  return "grid size-8 place-items-center rounded-[0.4375rem] text-[0.72rem] text-ink tabular hover:bg-surface-2";
}

/**
 * The month grid itself — the `‹ Month ›` switcher, the Monday-first weekday
 * row and the day buttons. `DateField` (a filter) and `DateTimeField` (a form
 * field) both open it in their own popover; neither owns a copy of the
 * arithmetic or the markup, so they cannot drift apart.
 */
export function MonthCalendar({
  value,
  month,
  onMonthChange,
  onPick,
  today = todayKey(),
}: MonthCalendarProps) {
  const cells = buildMonthGrid(month, today);

  return (
    <>
      <div className="month-nav flex w-full justify-between" role="group" aria-label="Month">
        <button
          type="button"
          className="icon-btn"
          aria-label="Previous month"
          onClick={() => onMonthChange(addMonths(month, -1))}
        >
          <ChevronLeftIcon className="size-4" />
        </button>

        <span aria-live="polite">{monthLabel(month)}</span>

        <button
          type="button"
          className="icon-btn"
          aria-label="Next month"
          onClick={() => onMonthChange(addMonths(month, 1))}
        >
          <ChevronRightIcon className="size-4" />
        </button>
      </div>

      <div
        data-testid="datefield-weekdays"
        aria-hidden="true"
        className="mt-2 grid grid-cols-7 gap-1"
      >
        {WEEKDAYS.map((weekday) => (
          <span
            key={weekday}
            className="py-1 text-center text-[0.59375rem] font-bold tracking-[0.14em] text-muted uppercase"
          >
            {weekday}
          </span>
        ))}
      </div>

      <div data-testid="datefield-grid" className="grid grid-cols-7 gap-1">
        {cells.map((cell) => (
          <button
            key={cell.key}
            type="button"
            aria-pressed={cell.key === value}
            onClick={() => onPick(cell.key)}
            className={dayClass(cell, cell.key === value)}
          >
            {cell.day}
          </button>
        ))}
      </div>
    </>
  );
}
