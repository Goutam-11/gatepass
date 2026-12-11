import { DomainError } from "./errors.js";

/**
 * A single request may not drain an event: without this cap one user can take
 * every remaining seat in one call, which is a booking-policy question rather
 * than a database one.
 */
export const MAX_TICKETS_PER_BOOKING = 10;

const isWholeNumberAtLeastOne = (value: unknown): value is number =>
  typeof value === "number" && Number.isInteger(value) && value >= 1;

const seatsLeft = (count: number): string =>
  `Only ${count} ${count === 1 ? "seat" : "seats"} left.`;

/**
 * Validates a requested ticket count against an event's remaining inventory.
 * Order matters: the caller can fix a policy breach, but cannot conjure seats,
 * so a policy breach is reported before an availability breach.
 */
export function assertValidTicketCount(tickets: unknown, seatsAvailable: number): number {
  if (!isWholeNumberAtLeastOne(tickets)) {
    throw new DomainError("TICKET_INVALID_COUNT", "Tickets must be a whole number of at least 1.", 400, {
      tickets: "must be an integer >= 1",
    });
  }

  if (tickets > MAX_TICKETS_PER_BOOKING) {
    throw new DomainError(
      "TICKET_LIMIT",
      `You can book at most ${MAX_TICKETS_PER_BOOKING} tickets in one booking.`,
      400,
      { tickets: `must be <= ${MAX_TICKETS_PER_BOOKING}` },
    );
  }

  if (!Number.isInteger(seatsAvailable) || seatsAvailable < 1) {
    throw new DomainError("SEATS_INSUFFICIENT", "This event is sold out.", 409);
  }

  if (tickets > seatsAvailable) {
    throw new DomainError("SEATS_INSUFFICIENT", seatsLeft(seatsAvailable), 409, {
      tickets: `must be <= ${seatsAvailable}`,
    });
  }

  return tickets;
}
