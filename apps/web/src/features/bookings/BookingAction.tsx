import type { BookingEvent, BookingWithEvent } from "../../api/types";
import { cancelState } from "./bookingState";

export type BookingActionProps = {
  booking: BookingWithEvent;
  event: BookingEvent | null;
  onCancel?: (() => void) | undefined;
  /** Only this row's request disables only this row's button. */
  cancelling?: boolean | undefined;
  /** Inline failure copy owned by the page; never the server's prose. */
  error?: string | null | undefined;
};

/**
 * §7.3's action column. The decision is data-driven, never optimistic: only a
 * confirmed booking on a future event offers Cancel, and the countdown is a
 * label, not a permission. Cancel is a ghost control, never a red slab — the
 * row is a stub, not an alarm. `cancelState` is the same decision the calendar
 * panel renders, so the two surfaces cannot disagree.
 */
export function BookingAction({
  booking,
  event,
  onCancel,
  cancelling = false,
  error = null,
}: BookingActionProps) {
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
      <button
        type="button"
        onClick={onCancel}
        disabled={cancelling}
        className="btn btn-ghost btn-sm"
      >
        Cancel
      </button>

      {state.startsIn === null ? null : (
        <p className="text-[0.75rem] text-muted tabular">{state.startsIn}</p>
      )}

      {error === null ? null : (
        <p role="alert" className="text-[0.75rem] text-danger">
          {error}
        </p>
      )}
    </div>
  );
}
