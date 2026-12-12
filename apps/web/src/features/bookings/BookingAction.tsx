import type { BookingEvent, BookingWithEvent } from "../../api/types";
import { cancelState } from "./bookingState";

export type BookingActionProps = {
  booking: BookingWithEvent;
  event: BookingEvent | null;
  /** Ask the page for the confirmation; the row never fires the request itself. */
  onCancel?: (() => void) | undefined;
};

/**
 * §7.3's action column. The decision is data-driven, never optimistic: only a
 * confirmed booking on a future event offers Cancel, and the countdown is a
 * label, not a permission. `cancelState` is the same decision the calendar
 * panel renders, so the two surfaces cannot disagree; the confirmation, the
 * in-flight lock and the failure copy belong to the page's dialog.
 */
export function BookingAction({ booking, event, onCancel }: BookingActionProps) {
  const state = cancelState(booking, event);

  if (state.kind === "cancelled") {
    return <p className="text-[0.8125rem] text-muted tabular">{state.copy}</p>;
  }

  if (state.kind === "removed") {
    return null;
  }

  if (state.kind === "started") {
    return <p className="text-[0.8125rem] text-muted">Event has started</p>;
  }

  return (
    <div className="flex flex-col items-start gap-1.5 sm:items-end">
      <button type="button" onClick={onCancel} className="btn btn-ghost btn-sm">
        Cancel
      </button>

      {state.startsIn === null ? null : (
        <p className="text-[0.75rem] text-muted tabular">{state.startsIn}</p>
      )}
    </div>
  );
}
