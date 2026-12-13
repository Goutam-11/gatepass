import type { Category } from "../generated/prisma/enums.js";
import type { Actor } from "../lib/actor.js";
import type { Clock } from "../lib/clock.js";
import type { PageWindow } from "../lib/pagination.js";
import type { RateLimiter } from "../lib/rateLimit.js";

export type { Actor };

export type BookingStatus = "confirmed" | "cancelled";

export type BookingRecord = {
  id: string;
  eventId: string;
  eventCode: string;
  userId: string;
  tickets: number;
  totalPaise: number;
  status: BookingStatus;
  bookedAt: Date;
  cancelledAt: Date | null;
};

/** The event fields a ticket needs to render without a second request. */
export type BookingEvent = {
  code: string;
  name: string;
  venue: string;
  /** D33: a booking row shows the event's city beside its venue. */
  city: string;
  /** The chip's colour and the calendar legend read this, never a guess. */
  category: Category;
  startsAt: Date;
  imageUrl: string | null;
};

export type BookingWithEvent = BookingRecord & { event: BookingEvent };

export type NewBooking = {
  eventId: string;
  userId: string;
  tickets: number;
  now: Date;
  /** The caller's idempotency key, or null when the header was absent. */
  idempotencyKey: string | null;
};

/** A booking and whether this request returned one an earlier attempt made. */
export type BookOutcome = { booking: BookingRecord; replay: boolean };

export type BookingPageResult = {
  data: BookingWithEvent[];
  meta: { page: number; pageSize: number; total: number };
};

/**
 * Every method either returns a row or null. A null is the statement saying "no
 * row matched your predicate", which is the service's cue for a domain error —
 * the adapter never invents an error the database did not raise.
 */
export type BookingRepository = {
  book(input: NewBooking): Promise<BookingRecord | null>;
  /** The replay lookup. Scoped to the caller: a key is unique per user, not globally. */
  findByIdempotencyKey(userId: string, key: string): Promise<BookingRecord | null>;
  cancel(bookingId: string, userId: string, now: Date): Promise<BookingRecord | null>;
  countByUser(userId: string): Promise<number>;
  pageByUser(userId: string, page: PageWindow): Promise<BookingWithEvent[]>;
};

export type BookingServiceDeps = { bookings: BookingRepository; clock: Clock };

/** D29's booking budget: 20 attempts per user per minute. */
export type BookingLimiters = { book: RateLimiter };

export type BookingService = {
  book(
    actor: Actor,
    eventId: string,
    input: unknown,
    idempotencyKey?: string | null,
  ): Promise<BookOutcome>;
  replay(actor: Actor, key: string): Promise<BookingRecord | null>;
  cancel(actor: Actor, bookingId: string): Promise<BookingRecord>;
  mine(actor: Actor, query: unknown): Promise<BookingPageResult>;
};
