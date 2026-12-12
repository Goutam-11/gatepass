import type { PrismaHandle } from "../db/client.js";
import { bookSeats, cancelBooking } from "./booking.sql.js";
import type { BookingRepository, BookingStatus, BookingWithEvent } from "./types.js";

/**
 * The port's adapter. The two writes live in booking.sql.ts because they are
 * raw statements (Prisma cannot express "decrement and insert atomically"), and
 * this file is what the rest of the app is allowed to know about.
 */
export function createBookingRepository(prisma: PrismaHandle): BookingRepository {
  return {
    book: (input) => bookSeats(prisma, input),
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
            select: { code: true, name: true, venue: true, startsAt: true, imageUrl: true },
          },
        },
      });

      return rows.map(toBookingWithEvent);
    },
  };
}

function toBookingWithEvent(row: {
  id: string;
  eventId: string;
  userId: string;
  tickets: number;
  totalPaise: number;
  status: BookingStatus;
  bookedAt: Date;
  cancelledAt: Date | null;
  event: {
    code: string;
    name: string;
    venue: string;
    startsAt: Date;
    imageUrl: string | null;
  };
}): BookingWithEvent {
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
