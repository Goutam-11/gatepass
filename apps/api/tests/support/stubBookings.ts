import {
  type BookingRecord,
  type BookingRepository,
  type BookingWithEvent,
  type NewBooking,
} from "../../src/bookings/types.js";

export const SAMPLE_BOOKING: BookingRecord = {
  id: "booking-1",
  eventId: "8f14e45f-ceea-467f-a1b2-3a1f0f0c9d21",
  eventCode: "GP-NEON-NIGHTS",
  userId: "user-1",
  tickets: 2,
  totalPaise: 299800,
  status: "confirmed",
  bookedAt: new Date("2026-12-12T09:00:00.000Z"),
  cancelledAt: null,
};

export const SAMPLE_WITH_EVENT: BookingWithEvent = {
  ...SAMPLE_BOOKING,
  event: {
    code: "GP-NEON-NIGHTS",
    name: "Neon Nights: Synthwave Live",
    venue: "Jawahar Kala Kendra, Jaipur",
    city: "Jaipur",
    category: "concert",
    startsAt: new Date("2027-02-14T13:30:00.000Z"),
    imageUrl: null,
  },
};

/**
 * A stub, not a fake: the booking rules live in SQL, so the service tests only
 * need to drive each outcome (a row, no row, a thrown error) and check what the
 * service asked for. The statement itself is tested against its text and params.
 */
export class StubBookingRepository implements BookingRepository {
  bookCalls: NewBooking[] = [];
  cancelCalls: { bookingId: string; userId: string; now: Date }[] = [];
  mineCalls: { userId: string; skip: number; take: number }[] = [];
  replayCalls: { userId: string; key: string }[] = [];

  bookResult: BookingRecord | null = { ...SAMPLE_BOOKING };
  cancelResult: BookingRecord | null = { ...SAMPLE_BOOKING };
  replayResult: BookingRecord | null = null;
  rows: BookingWithEvent[] = [{ ...SAMPLE_WITH_EVENT }];

  /**
   * The race lever: the first N lookups miss even though a row exists, so a
   * test can make the pre-charge lookup lose to a concurrent writer.
   */
  replayMisses = 0;
  /** The losing side of the unique index, as the driver raises it. */
  bookError: unknown = null;

  async book(input: NewBooking): Promise<BookingRecord | null> {
    this.bookCalls.push(input);
    if (this.bookError !== null) {
      throw this.bookError;
    }
    return this.bookResult;
  }

  async findByIdempotencyKey(userId: string, key: string): Promise<BookingRecord | null> {
    this.replayCalls.push({ userId, key });
    if (this.replayMisses > 0) {
      this.replayMisses -= 1;
      return null;
    }
    return this.replayResult === null ? null : { ...this.replayResult };
  }

  async cancel(bookingId: string, userId: string, now: Date): Promise<BookingRecord | null> {
    this.cancelCalls.push({ bookingId, userId, now });
    return this.cancelResult;
  }

  async countByUser(): Promise<number> {
    return this.rows.length;
  }

  async pageByUser(userId: string, { skip, take }: { skip: number; take: number }): Promise<
    BookingWithEvent[]
  > {
    this.mineCalls.push({ userId, skip, take });
    return this.rows.slice(skip, skip + take);
  }
}
