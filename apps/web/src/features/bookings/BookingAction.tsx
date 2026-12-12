import type { BookingEvent, BookingWithEvent } from "../../api/types";
import { formatShortDate, isStarted } from "../../lib/format";
import { startsInLabel } from "./startsInLabel";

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
 * label, not a permission.
 */
export function BookingAction({
  booking,
  event,
  onCancel,
  cancelling = false,
  error = null,
}: BookingActionProps) {
  if (booking.status === "cancelled") {
    return (
      <p className="text-muted">
        {booking.cancelledAt === null
          ? "Cancelled"
          : `Cancelled on ${formatShortDate(booking.cancelledAt)}`}
      </p>
    );
  }

  if (event === null) {
    return null;
  }

  if (isStarted(event.startsAt)) {
    return <p className="text-muted">Event has started</p>;
  }

  const startsIn = startsInLabel(event.startsAt);

  return (
    <>
      <button
        type="button"
        onClick={onCancel}
        disabled={cancelling}
        className="btn bg-ink px-3 py-1.5 text-white hover:bg-ink/85"
      >
        Cancel
      </button>
      {startsIn === null ? null : <p className="mt-1 text-xs text-muted">{startsIn}</p>}
      {error === null ? null : (
        <p role="alert" className="mt-2 text-xs text-danger">
          {error}
        </p>
      )}
    </>
  );
}
