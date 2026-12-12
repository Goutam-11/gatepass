import type { PrismaHandle } from "../db/client.js";
import type { NewBooking, BookingRecord } from "./types.js";

export async function bookSeats(prisma: PrismaHandle, input: NewBooking): Promise<BookingRecord | null> {
  void prisma;
  void input;
  throw new Error("not implemented");
}

export async function cancelBooking(
  prisma: PrismaHandle,
  bookingId: string,
  userId: string,
  now: Date,
): Promise<BookingRecord | null> {
  void prisma;
  void bookingId;
  void userId;
  void now;
  throw new Error("not implemented");
}
