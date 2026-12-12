import { DomainError } from "../lib/errors.js";
import { isUuid } from "../lib/uuid.js";
import { assertBookRequest, parseBookingQuery } from "./validation.js";
import type { BookingService, BookingServiceDeps } from "./types.js";

/**
 * One message for every refusal on the booking path — missing event, started
 * event, not enough seats — because telling them apart would let a caller probe
 * which ids exist and how full an event is.
 */
const NOT_BOOKABLE = new DomainError("EVENT_NOT_BOOKABLE", "This event is not bookable.", 409);

const NOT_CANCELLABLE = new DomainError("NOT_CANCELLABLE", "This booking cannot be cancelled.", 409);

export function createBookingService({ bookings, clock }: BookingServiceDeps): BookingService {
  return {
    async book(actor, eventId, input) {
      const tickets = assertBookRequest(input);

      // A path that cannot be a uuid would make the driver raise; it matches no
      // event, which is the same answer "not bookable".
      if (!isUuid(eventId)) {
        throw NOT_BOOKABLE;
      }

      const booking = await bookings.book({ eventId, userId: actor.id, tickets, now: clock.now() });
      if (booking === null) {
        throw NOT_BOOKABLE;
      }

      return booking;
    },

    async cancel(actor, bookingId) {
      if (!isUuid(bookingId)) {
        throw NOT_CANCELLABLE;
      }

      const cancelled = await bookings.cancel(bookingId, actor.id, clock.now());
      if (cancelled === null) {
        throw NOT_CANCELLABLE;
      }

      return cancelled;
    },

    mine: notImplemented,
  };
}

/** Each behaviour lands in its own red → green → refactor cycle. */
function notImplemented(): never {
  throw new Error("not implemented");
}
