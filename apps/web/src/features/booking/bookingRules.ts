import type { EventDto } from "../../api/types";
import { isStarted } from "../../lib/format";

/** The API's per-request cap (PLAN §3.4): one booking is never more than ten seats. */
export const MAX_TICKETS_PER_BOOKING = 10;

export type BookingGate = {
  /** min(10, seatsAvailable) — where the plus button stops. */
  maxTickets: number;
  /** The confirm button's label when booking is closed, else null. */
  closedLabel: "Sold out" | "Booking closed" | null;
};

/**
 * The two server rules the dialog shows before it calls the API: the ticket
 * ceiling and the reason a closed event cannot be booked. Sold out wins over
 * started: the seats, not the clock, is why the last customer cannot act.
 */
export function bookingGate(event: EventDto, now?: Date): BookingGate {
  return {
    maxTickets: Math.min(MAX_TICKETS_PER_BOOKING, event.seatsAvailable),
    closedLabel:
      event.seatsAvailable === 0
        ? "Sold out"
        : isStarted(event.startsAt, now)
          ? "Booking closed"
          : null,
  };
}
