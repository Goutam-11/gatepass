import type { BookingEvent, BookingWithEvent } from "../../api/types";
import { formatShortDate, isStarted } from "../../lib/format";
import { startsInLabel } from "./startsInLabel";

export type BookingActionProps = {
  booking: BookingWithEvent;
  event: BookingEvent | null;
  /** Wired to POST /api/bookings/:id/cancel in the next behaviour. */
  onCancel?: (() => void) | undefined;
};

/**
 * §7.3's action column. The decision is data-driven, never optimistic: only a
 * confirmed booking on a future event offers Cancel, and the countdown is a
 * label, not a permission.
 */
export function BookingAction({ booking, event, onCancel }: BookingActionProps) {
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
        className="btn bg-ink px-3 py-1.5 text-white hover:bg-ink/85"
      >
        Cancel
      </button>
      {startsIn === null ? null : <p className="mt-1 text-xs text-muted">{startsIn}</p>}
    </>
  );
}
