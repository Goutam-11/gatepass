import type { Booking as BookingModel, Event as EventModel } from "../generated/prisma/client.js";
import type { PrismaHandle } from "../db/client.js";
import { bookSeats, cancelBooking, findBookingByKey } from "./booking.sql.js";
import type { BookingRepository, BookingWithEvent } from "./types.js";

/**
 * The port's adapter. The two writes live in booking.sql.ts because they are
 * raw statements (Prisma cannot express "decrement and insert atomically"), and
 * this file is what the rest of the app is allowed to know about.
 */
export function createBookingRepository(prisma: PrismaHandle): BookingRepository {
  return {
    book: (input) => bookSeats(prisma, input),
    findByIdempotencyKey: (userId, key) => findBookingByKey(prisma, userId, key),
    cancel: (bookingId, userId, now) => cancelBooking(prisma, bookingId, userId, now),
    async countByUser(userId): Promise<number> {
      return prisma.booking.count({ where: { userId } });
    },

    async pageByUser(userId, { skip, take }): Promise<BookingWithEvent[]> {
      const rows = await prisma.booking.findMany({
        where: { userId },
        // Newest first; id breaks a same-instant tie so pages cannot overlap.
        orderBy: [{ bookedAt: "desc" }, { id: "asc" }],
        skip,
        take,
        include: {
          event: {
            select: {
              code: true,
              name: true,
              venue: true,
              city: true,
              category: true,
              startsAt: true,
              imageUrl: true,
            },
          },
        },
      });

      return rows.map(toBookingWithEvent);
    },
  };
}

/** The row the include actually returns, described by the generated model. */
type BookingWithEventRow = BookingModel & {
  event: Pick<
    EventModel,
    "code" | "name" | "venue" | "city" | "category" | "startsAt" | "imageUrl"
  >;
};

function toBookingWithEvent(row: BookingWithEventRow): BookingWithEvent {
  return {
    id: row.id,
    eventId: row.eventId,
    eventCode: row.event.code,
    userId: row.userId,
    tickets: row.tickets,
    totalPaise: row.totalPaise,
    status: row.status,
    bookedAt: row.bookedAt,
    cancelledAt: row.cancelledAt,
    event: row.event,
  };
}
