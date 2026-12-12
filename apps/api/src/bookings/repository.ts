import type { PrismaHandle } from "../db/client.js";
import { bookSeats, cancelBooking } from "./booking.sql.js";
import type { BookingRepository } from "./types.js";

/**
 * The port's adapter. The two writes live in booking.sql.ts because they are
 * raw statements (Prisma cannot express "decrement and insert atomically"), and
 * this file is what the rest of the app is allowed to know about.
 */
export function createBookingRepository(prisma: PrismaHandle): BookingRepository {
  return {
    book: (input) => bookSeats(prisma, input),
    cancel: (bookingId, userId, now) => cancelBooking(prisma, bookingId, userId, now),
    countByUser: notImplemented,
    pageByUser: notImplemented,
  };
}

function notImplemented(): never {
  throw new Error("not implemented");
}
