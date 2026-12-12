import {
  useEffect,
  useId,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
} from "react";
import { monthOf, todayMonth, type Month } from "../features/bookings/calendar";
import { formatShortDate } from "../lib/format";
import { usePopoverPlacement } from "../lib/usePopoverPlacement";
import { ChevronDownIcon } from "./icons";
import { MonthCalendar } from "./MonthCalendar";
import { popoverSideClass } from "./popoverSideClass";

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
  const placement = usePopoverPlacement(triggerRef, dialogRef, open);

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

    dialogRef.current?.focus({ preventScroll: true });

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
          style={{ maxHeight: placement.maxHeight }}
          className={`absolute left-0 z-40 max-h-[calc(100dvh-2rem)] w-[17.5rem] max-w-[calc(100vw-2rem)] overflow-y-auto rounded-[var(--radius-card)] border border-line bg-surface p-3 shadow-lift sm:left-auto sm:right-0 ${popoverSideClass(placement.side)}`}
        >
          <MonthCalendar
            value={value}
            month={month}
            onMonthChange={setMonth}
            onPick={choose}
          />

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
