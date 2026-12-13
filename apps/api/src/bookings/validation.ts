import { DomainError } from "../lib/errors.js";
import { MAX_TICKETS_PER_BOOKING } from "../lib/tickets.js";
import { parsePageRequest, type PageRequest } from "../lib/pagination.js";

/**
 * Body of POST /api/events/:id/book.
 *
 * Only the count is judged here. Whether the event is still upcoming and still
 * has the seats is decided by the statement that decrements them, so this
 * function never reads the database and the two checks cannot disagree.
 */
export function assertBookRequest(raw: unknown): number {
  const { tickets } = asRecord(raw);

  if (typeof tickets !== "number" || !Number.isInteger(tickets) || tickets < 1) {
    throw new DomainError(
      "TICKET_INVALID_COUNT",
      "Tickets must be a whole number of at least 1.",
      400,
      { tickets: "must be an integer >= 1" },
    );
  }

  if (tickets > MAX_TICKETS_PER_BOOKING) {
    throw new DomainError(
      "TICKET_LIMIT",
      `You can book at most ${MAX_TICKETS_PER_BOOKING} tickets in one booking.`,
      400,
      { tickets: `must be <= ${MAX_TICKETS_PER_BOOKING}` },
    );
  }

  return tickets;
}

/** GET /api/bookings/me paginates like every other list (D28). */
export function parseBookingQuery(raw: unknown): PageRequest {
  return parsePageRequest(raw);
}

const IDEMPOTENCY_KEY_MIN_LENGTH = 8;
const IDEMPOTENCY_KEY_MAX_LENGTH = 255;
const IDEMPOTENCY_KEY_RULE = "must be 8–255 characters";

/**
 * The optional `Idempotency-Key` header. An absent header is today's behaviour;
 * a present-but-malformed one is a client error rather than silently ignored,
 * because ignoring it is what would double-book.
 */
export function parseIdempotencyKey(raw: string | undefined): string | null {
  if (raw === undefined) {
    return null;
  }

  if (!isIdempotencyKey(raw)) {
    throw new DomainError(
      "VALIDATION",
      `The Idempotency-Key header ${IDEMPOTENCY_KEY_RULE}.`,
      400,
      { idempotencyKey: IDEMPOTENCY_KEY_RULE },
    );
  }

  return raw;
}

/** The pre-charge lookup only needs to know whether a key is worth looking for. */
export function isIdempotencyKey(value: string): boolean {
  return value.length >= IDEMPOTENCY_KEY_MIN_LENGTH && value.length <= IDEMPOTENCY_KEY_MAX_LENGTH;
}

function asRecord(raw: unknown): Record<string, unknown> {
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) {
    throw new DomainError("TICKET_INVALID_COUNT", "Tickets must be a whole number of at least 1.", 400, {
      tickets: "must be an integer >= 1",
    });
  }

  return raw as Record<string, unknown>;
}
