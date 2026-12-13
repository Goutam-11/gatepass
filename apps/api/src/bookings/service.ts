import { DomainError } from "../lib/errors.js";
import { clampPage, pageWindow } from "../lib/pagination.js";
import { isUniqueViolation } from "../lib/prismaErrors.js";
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
    async book(actor, eventId, input, idempotencyKey = null) {
      const tickets = assertBookRequest(input);

      try {
        const booking = await bookings.book({
          eventId: uuidOr(eventId, notBookable()),
          userId: actor.id,
          tickets,
          now: clock.now(),
          idempotencyKey,
        });
        if (booking === null) {
          throw notBookable();
        }

        return { booking, replay: false };
      } catch (error) {
        // Two retries can both miss the replay lookup and both run the CTE. The
        // unique index lets exactly one write; the loser is not an error, it is
        // a replay that has to read the row the winner committed. `23505`
        // through the Neon HTTP adapter, `P2002` client-side — matched
        // structurally for the reason lib/prismaErrors.ts exists.
        if (idempotencyKey !== null && isUniqueViolation(error)) {
          const existing = await bookings.findByIdempotencyKey(actor.id, idempotencyKey);
          if (existing !== null) {
            return { booking: existing, replay: true };
          }
        }

        throw error;
      }
    },

    async replay(actor, key) {
      return bookings.findByIdempotencyKey(actor.id, key);
    },

    async cancel(actor, bookingId) {
      const cancelled = await bookings.cancel(uuidOr(bookingId, notCancellable()), actor.id, clock.now());
      if (cancelled === null) {
        throw notCancellable();
      }

      return cancelled;
    },

    async mine(actor, query) {
      // Same shape as the catalogue's page (see events/service.ts): ask for the
      // total and the requested page together, clamp when the answers arrive,
      // and pay for a second read only when the request was past the end.
      const request = parseBookingQuery(query);
      const [total, asked] = await Promise.all([
        bookings.countByUser(actor.id),
        bookings.pageByUser(actor.id, pageWindow(request)),
      ]);
      const page = clampPage(request, total);

      if (page.page === request.page || total === 0) {
        return { data: asked, meta: { ...page, total } };
      }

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
