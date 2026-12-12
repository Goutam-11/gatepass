import { DomainError } from "../lib/errors.js";
import { clampPage, pageWindow } from "../lib/pagination.js";
import { isUuid } from "../lib/uuid.js";
import { assertBookRequest, parseBookingQuery } from "./validation.js";
import type { BookingService, BookingServiceDeps } from "./types.js";

/**
 * One message for every refusal on the booking path — missing event, started
 * event, not enough seats — because telling them apart would let a caller probe
 * which ids exist and how full an event is.
 */
/** Built per throw so a Worker log points at the request that failed, not at module load. */
const notBookable = (): DomainError =>
  new DomainError("EVENT_NOT_BOOKABLE", "This event is not bookable.", 409);

const notCancellable = (): DomainError =>
  new DomainError("NOT_CANCELLABLE", "This booking cannot be cancelled.", 409);

export function createBookingService({ bookings, clock }: BookingServiceDeps): BookingService {
  return {
    async book(actor, eventId, input) {
      const tickets = assertBookRequest(input);

      const booking = await bookings.book({
        eventId: uuidOr(eventId, notBookable()),
        userId: actor.id,
        tickets,
        now: clock.now(),
      });
      if (booking === null) {
        throw notBookable();
      }

      return booking;
    },

    async cancel(actor, bookingId) {
      const cancelled = await bookings.cancel(uuidOr(bookingId, notCancellable()), actor.id, clock.now());
      if (cancelled === null) {
        throw notCancellable();
      }

      return cancelled;
    },

    async mine(actor, query) {
      const total = await bookings.countByUser(actor.id);
      const page = clampPage(parseBookingQuery(query), total);
      const data = await bookings.pageByUser(actor.id, pageWindow(page));

      return { data, meta: { ...page, total } };
    },
  };
}

/**
 * A path parameter that cannot be a uuid would make the driver raise instead of
 * matching nothing, so it is answered with the same domain error a missing row
 * would produce.
 */
function uuidOr(id: string, refusal: DomainError): string {
  return isUuid(id) ? id : raise(refusal);
}

function raise(error: DomainError): never {
  throw error;
}

/** Each behaviour lands in its own red → green → refactor cycle. */
function notImplemented(): never {
  throw new Error("not implemented");
}
