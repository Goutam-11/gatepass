import {
  useEffect,
  useId,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
} from "react";
import {
  addMonths,
  buildMonthGrid,
  monthLabel,
  monthOf,
  todayKey,
  todayMonth,
  WEEKDAYS,
  type CalendarCell,
  type Month,
} from "../features/bookings/calendar";
import { formatShortDate } from "../lib/format";
import { ChevronDownIcon, ChevronLeftIcon, ChevronRightIcon } from "./icons";

export type DateFieldProps = {
  /** Visible chip text, e.g. "From". */
  label: string;
  /** Accessible name when it differs from the visible label, e.g. "From date". */
  ariaLabel?: string;
  /** `YYYY-MM-DD`, or "" for "no date". */
  value: string;
  onChange(value: string): void;
};

/** The month the popover opens on: the value's, else the current one. */
function monthOfValue(value: string): Month {
  const parsed = monthOf(`${value}T00:00:00.000Z`);
  return parsed ?? todayMonth();
}

/** The value as the chip reads it: `From · 14 Feb`. */
function chipText(label: string, value: string): string {
  return value === "" ? label : `${label} · ${formatShortDate(`${value}T00:00:00.000Z`)}`;
}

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
 * The themed date filter: a chip that opens a small month calendar instead of
 * Chrome's own picker. Monday-first, the neighbouring months muted, `‹ Month ›`
 * to move, today and the chosen day marked; picking a day writes `YYYY-MM-DD`
 * and closes, Clear empties it, Escape and a click outside close it.
 */
export function DateField({ label, ariaLabel = label, value, onChange }: DateFieldProps) {
  const dialogId = useId();
  const [open, setOpen] = useState(false);
  const [month, setMonth] = useState<Month>(() => monthOfValue(value));
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const dialogRef = useRef<HTMLDivElement>(null);

  function close(focusTrigger: boolean): void {
    setOpen(false);
    if (focusTrigger) {
      triggerRef.current?.focus();
    }
  }

  function openCalendar(): void {
    setMonth(monthOfValue(value));
    setOpen(true);
  }

  useEffect(() => {
    if (!open) {
      return;
    }

    dialogRef.current?.focus();

    function onPointerDown(event: PointerEvent): void {
      const target = event.target;
      if (
        rootRef.current !== null &&
        target instanceof Node &&
        !rootRef.current.contains(target)
      ) {
        setOpen(false);
      }
    }

    document.addEventListener("pointerdown", onPointerDown);
    return () => document.removeEventListener("pointerdown", onPointerDown);
  }, [open]);

  function choose(day: string): void {
    onChange(day);
    close(true);
  }

  function clear(): void {
    onChange("");
    close(true);
  }

  function handleKeyDown(event: ReactKeyboardEvent<HTMLDivElement>): void {
    if (event.key === "Escape") {
      event.preventDefault();
      close(true);
    }
  }

  const cells = buildMonthGrid(month, todayKey());

  return (
    <div ref={rootRef} className="relative inline-flex">
      <button
        ref={triggerRef}
        type="button"
        className="chip chip-select"
        aria-label={ariaLabel}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={open ? dialogId : undefined}
        onClick={() => {
          if (open) {
            close(true);
          } else {
            openCalendar();
          }
        }}
      >
        {chipText(label, value)}
        <ChevronDownIcon />
      </button>

      {open ? (
        <div
          ref={dialogRef}
          id={dialogId}
          role="dialog"
          aria-label={`${ariaLabel} calendar`}
          tabIndex={-1}
          onKeyDown={handleKeyDown}
          className="absolute top-[calc(100%+0.375rem)] left-0 z-40 w-[17.5rem] max-w-[calc(100vw-2rem)] rounded-[var(--radius-card)] border border-line bg-surface p-3 shadow-lift sm:left-auto sm:right-0"
        >
          <div className="month-nav flex w-full justify-between" role="group" aria-label="Month">
            <button
              type="button"
              className="icon-btn"
              aria-label="Previous month"
              onClick={() => setMonth((current) => addMonths(current, -1))}
            >
              <ChevronLeftIcon className="size-4" />
            </button>

            <span aria-live="polite">{monthLabel(month)}</span>

            <button
              type="button"
              className="icon-btn"
              aria-label="Next month"
              onClick={() => setMonth((current) => addMonths(current, 1))}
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
                onClick={() => choose(cell.key)}
                className={dayClass(cell, cell.key === value)}
              >
                {cell.day}
              </button>
            ))}
          </div>

          <div className="mt-2 border-t border-line pt-2 text-right">
            <button type="button" className="btn btn-quiet btn-xs" onClick={clear}>
              Clear
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
