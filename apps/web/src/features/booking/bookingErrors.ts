import { ApiError } from "../../api/client";

/**
 * Every failure the booking call can produce, as copy, in one place. The
 * server's message never reaches the DOM: a 500 can name internals.
 *
 * The 409 branch speaks from the seats the dialog was opened with — the event
 * prop may be a few seconds stale, and the user still decides the new count.
 */
export function describeBookingFailure(failure: unknown, seatsAvailable: number): string {
  if (failure instanceof ApiError) {
    if (failure.code === "EVENT_NOT_BOOKABLE") {
      return `Only ${seatsAvailable} seats left — adjust your tickets.`;
    }

    if (failure.code === "RATE_LIMITED") {
      return "Too many booking attempts. Try again in a minute.";
    }
  }

  return "Something went wrong. Try again.";
}
