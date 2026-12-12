import type { BookingEvent, BookingWithEvent } from "../../api/types";
import { formatShortDate, isStarted } from "../../lib/format";
import { startsInLabel } from "./startsInLabel";

/** `1 ticket`, `2 tickets` — the plural rule lives here, not in the JSX. */
export function ticketCopy(tickets: number): string {
  return tickets === 1 ? "1 ticket" : `${tickets} tickets`;
}

export type CancelState =
  | { kind: "cancelled"; copy: string }
  | { kind: "removed" }
  | { kind: "started" }
  | { kind: "open"; startsIn: string | null };

/**
 * §7.3's one decision: only a confirmed booking on a live event may be
 * cancelled, and the countdown is a label, never a permission. The row and the
 * calendar's side panel both read it here, so the two copies cannot drift.
 */
export function cancelState(booking: BookingWithEvent, event: BookingEvent | null): CancelState {
  if (booking.status === "cancelled") {
    return {
      kind: "cancelled",
      copy:
        booking.cancelledAt === null
          ? "Cancelled"
          : `Cancelled on ${formatShortDate(booking.cancelledAt)}`,
    };
  }

  if (event === null) {
    return { kind: "removed" };
  }

  if (isStarted(event.startsAt)) {
    return { kind: "started" };
  }

  return { kind: "open", startsIn: startsInLabel(event.startsAt) };
}
