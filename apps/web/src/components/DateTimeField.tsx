import {
  useEffect,
  useId,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
} from "react";
import { monthOf, todayKey, todayMonth, type Month } from "../features/bookings/calendar";
import { istLocalToUtc } from "../features/organizer/istDateTime";
import { formatIST } from "../lib/format";
import { usePopoverPlacement } from "../lib/usePopoverPlacement";
import { ChevronDownIcon } from "./icons";
import { MonthCalendar } from "./MonthCalendar";
import { popoverSideClass } from "./popoverSideClass";

export type DateTimeFieldProps = {
  /** The control's accessible name, e.g. "Starts at (IST)". */
  label?: string;
  /** `YYYY-MM-DDTHH:mm`, the IST wall clock the forms already hold; "" is empty. */
  value: string;
  onChange(value: string): void;
  /** `Field`'s `<label htmlFor>` target. */
  id?: string;
  "aria-label"?: string;
  /** Cloned in by `Field` when the field has an error; must reach the trigger. */
  "aria-invalid"?: boolean;
  /** Cloned in by `Field` for its hint and error text. */
  "aria-describedby"?: string;
};

const STAMP = /^(\d{4}-\d{2}-\d{2})T(\d{2}):(\d{2})$/;

/** 24 slots; an hour picker does not need a scrollbar per day. */
const HOURS: readonly string[] = Array.from({ length: 24 }, (_, hour) =>
  String(hour).padStart(2, "0"),
);

/** The five-minute grid, plus the value's own minute when it is off-grid. */
const GRID_MINUTES: readonly string[] = Array.from({ length: 12 }, (_, step) =>
  String(step * 5).padStart(2, "0"),
);

function minuteChoices(current: string | undefined): readonly string[] {
  if (current === undefined || GRID_MINUTES.includes(current)) {
    return GRID_MINUTES;
  }

  // 19:37 must stay 19:37: the minute it was stored with joins the list in
  // order, so it is visible, choosable, and never snapped to 19:35 or 19:40.
  return [...GRID_MINUTES, current].sort((left, right) => Number(left) - Number(right));
}

/** The parts of the local-IST string the pickers read and write. */
function partsOf(value: string): {
  day: string | undefined;
  hour: string | undefined;
  minute: string | undefined;
} {
  const match = STAMP.exec(value);
  if (match === null) {
    return { day: undefined, hour: undefined, minute: undefined };
  }

  return { day: match[1], hour: match[2], minute: match[3] };
}

/** The month the popover opens on: the value's, else the current one. */
function monthOfValue(value: string): Month {
  const { day } = partsOf(value);
  const parsed = day === undefined ? null : monthOf(`${day}T00:00:00.000Z`);
  return parsed ?? todayMonth();
}

function slotClass(selected: boolean): string {
  return selected
    ? "block w-full rounded-[0.3125rem] bg-ink px-1.5 py-1 text-center text-[0.72rem] font-semibold text-canvas tabular"
    : "block w-full rounded-[0.3125rem] px-1.5 py-1 text-center text-[0.72rem] text-ink-2 tabular hover:bg-surface";
}

/**
 * The form's themed date-and-time control: a `.field` trigger that shows the
 * stored IST wall clock ("01 May 2027 · 7:30 PM") and opens one popover with
 * the month calendar plus an hour column and a minute column. The value in and
 * out is the same `YYYY-MM-DDTHH:mm` local-IST string the forms already send
 * through `istDateTime.ts`, so the API contract is untouched.
 *
 * One visit can set all three parts: a day keeps the time, an hour keeps the
 * date and the minute, and the popover stays open between the picks.
 */
export function DateTimeField({
  label,
  value,
  onChange,
  id,
  "aria-label": ariaLabel,
  "aria-invalid": ariaInvalid,
  "aria-describedby": ariaDescribedBy,
}: DateTimeFieldProps) {
  const dialogId = useId();
  const [open, setOpen] = useState(false);
  const [month, setMonth] = useState<Month>(() => monthOfValue(value));
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  const placement = usePopoverPlacement(triggerRef, dialogRef, open);

  const name = ariaLabel ?? label;
  const { day, hour, minute } = partsOf(value);
  const chosen = day !== undefined;
  const display = chosen ? formatIST(istLocalToUtc(value)) : "Choose a date and time";

  function close(focusTrigger: boolean): void {
    setOpen(false);
    if (focusTrigger) {
      triggerRef.current?.focus();
    }
  }

  function openPicker(): void {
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

  /** A day pick keeps whatever time the field already had (midnight when empty). */
  function chooseDay(nextDay: string): void {
    const time = hour !== undefined && minute !== undefined ? `${hour}:${minute}` : "00:00";
    onChange(`${nextDay}T${time}`);
  }

  /** An hour pick keeps the date and the minute, grid or off-grid. */
  function chooseHour(nextHour: string): void {
    onChange(`${day ?? todayKey()}T${nextHour}:${minute ?? "00"}`);
  }

  function chooseMinute(nextMinute: string): void {
    onChange(`${day ?? todayKey()}T${hour ?? "00"}:${nextMinute}`);
  }

  /** Empty the field, the same way the date filter's Clear does. */
  function clear(): void {
    onChange("");
    close(true);
  }

  function handleKeyDown(event: ReactKeyboardEvent<HTMLDivElement>): void {
    if (event.key === "Escape") {
      event.preventDefault();
      // The dialog this field may live in listens for Escape on the document;
      // closing the picker must not close the form behind it.
      event.stopPropagation();
      close(true);
    }
  }

  return (
    <div ref={rootRef} className="relative w-full">
      <button
        ref={triggerRef}
        id={id}
        type="button"
        className="field flex w-full items-center justify-between gap-2 text-left"
        aria-label={name}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={open ? dialogId : undefined}
        aria-invalid={ariaInvalid}
        aria-describedby={ariaDescribedBy}
        onClick={() => {
          if (open) {
            close(true);
          } else {
            openPicker();
          }
        }}
      >
        <span className={chosen ? "truncate tabular" : "truncate text-muted"}>{display}</span>
        <ChevronDownIcon className="size-4 shrink-0 text-muted" />
      </button>

      {open ? (
        <div
          ref={dialogRef}
          id={dialogId}
          role="dialog"
          aria-label={name === undefined ? "Date and time picker" : `${name} picker`}
          tabIndex={-1}
          onKeyDown={handleKeyDown}
          style={{ maxHeight: placement.maxHeight }}
          className={`absolute left-0 z-40 max-h-[calc(100dvh-2rem)] w-[18rem] max-w-[calc(100vw-2rem)] overflow-y-auto rounded-[var(--radius-card)] border border-line bg-surface p-3 shadow-lift ${popoverSideClass(placement.side)}`}
        >
          <MonthCalendar
            value={day ?? ""}
            month={month}
            onMonthChange={setMonth}
            onPick={chooseDay}
          />

          <div className="mt-2 border-t border-line pt-2 text-right">
            <button type="button" className="btn btn-quiet btn-xs" onClick={clear}>
              Clear
            </button>
          </div>

          <div className="mt-2 flex gap-2 border-t border-line pt-2">
            <div className="flex-1">
              <p className="eyebrow mb-1 px-1">Hour</p>
              <div
                role="group"
                aria-label="Hour"
                className="max-h-32 overflow-y-auto rounded-[0.4375rem] bg-surface-2 p-1"
              >
                {HOURS.map((slot) => (
                  <button
                    key={slot}
                    type="button"
                    aria-pressed={slot === hour}
                    className={slotClass(slot === hour)}
                    onClick={() => chooseHour(slot)}
                  >
                    {slot}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex-1">
              <p className="eyebrow mb-1 px-1">Minute</p>
              <div
                role="group"
                aria-label="Minute"
                className="max-h-32 overflow-y-auto rounded-[0.4375rem] bg-surface-2 p-1"
              >
                {minuteChoices(minute).map((slot) => (
                  <button
                    key={slot}
                    type="button"
                    aria-pressed={slot === minute}
                    className={slotClass(slot === minute)}
                    onClick={() => chooseMinute(slot)}
                  >
                    {slot}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
