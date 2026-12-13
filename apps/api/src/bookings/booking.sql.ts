import type { PrismaHandle } from "../db/client.js";
import type { BookingRecord, NewBooking } from "./types.js";

/**
 * The row as Postgres returns it: snake_case, and times as text through the
 * Neon HTTP driver rather than Date objects.
 */
type RawBookingRow = {
  id: string;
  event_id: string;
  code: string;
  user_id: string;
  tickets: number;
  total_paise: number;
  status: string;
  booked_at: Date | string;
  cancelled_at: Date | string | null;
};

/**
 * D13's whole reason for existing: the decrement and the insert are one
 * statement, so there is no instant where seats are gone without a booking row
 * and no interactive transaction is needed (the Neon HTTP adapter cannot open
 * one).
 *
 * The predicate carries all three rules at once: the event must still be
 * upcoming, it must still have the seats, and only then does the INSERT ... SELECT
 * see a row to turn into a booking. An empty result is the answer "not
 * bookable", not an error.
 *
 * The price is snapshotted here (`price_paise * tickets`), so a later price
 * change cannot rewrite what a customer already paid.
 *
 * A supplied `Idempotency-Key` rides in the same INSERT: the unique index on
 * `(user_id, idempotency_key)` refuses a concurrent duplicate inside this one
 * atomic statement, and because it is one statement the loser's seat decrement
 * is rolled back with the refused insert. The service turns that `23505` into a
 * replay read instead of an error.
 */
export async function bookSeats(
  prisma: PrismaHandle,
  { eventId, userId, tickets, now, idempotencyKey }: NewBooking,
): Promise<BookingRecord | null> {
  const rows = await prisma.$queryRaw<RawBookingRow[]>`
    WITH picked AS (
      UPDATE events
         SET seats_available = seats_available - ${tickets}
       WHERE id = ${eventId}::uuid
         AND starts_at > ${now}
         AND seats_available >= ${tickets}
      RETURNING id, code, price_paise
    ), taken AS (
      INSERT INTO bookings
             (id, event_id, user_id, tickets, total_paise, status, booked_at, idempotency_key)
      SELECT gen_random_uuid(), picked.id, ${userId}::uuid, ${tickets},
             picked.price_paise * ${tickets}, 'confirmed', ${now}, ${idempotencyKey}::text
        FROM picked
      RETURNING id, event_id, user_id, tickets, total_paise, status, booked_at, cancelled_at
    )
    SELECT taken.id, taken.event_id, picked.code, taken.user_id, taken.tickets,
           taken.total_paise, taken.status, taken.booked_at, taken.cancelled_at
      FROM taken JOIN picked ON picked.id = taken.event_id
  `;

  const row = rows[0];
  return row === undefined ? null : toBookingRecord(row);
}

/**
 * The replay read: has this caller already booked under this key?
 *
 * It is deliberately a read of the row itself, not a remembered response: the
 * booking is the source of truth, so a replay after a restart, a deploy or a
 * different isolate still returns the same tickets, price and cancellation
 * state. Scoped to the user because the unique index is.
 */
export async function findBookingByKey(
  prisma: PrismaHandle,
  userId: string,
  idempotencyKey: string,
): Promise<BookingRecord | null> {
  const rows = await prisma.$queryRaw<RawBookingRow[]>`
    SELECT b.id, b.event_id, e.code, b.user_id, b.tickets, b.total_paise,
           b.status, b.booked_at, b.cancelled_at
      FROM bookings b
      JOIN events e ON e.id = b.event_id
     WHERE b.user_id = ${userId}::uuid
       AND b.idempotency_key = ${idempotencyKey}
     LIMIT 1
  `;

  const row = rows[0];
  return row === undefined ? null : toBookingRecord(row);
}

/**
 * The inverse statement. It marks the booking cancelled and adds the tickets
 * back in one go, because a crash between the two would lose the seats forever.
 *
 * Every rule is a predicate: the caller owns the booking, it is still confirmed,
 * and its event has not started. No row means "not cancellable" — already
 * cancelled, started, someone else's, or nonexistent — and the service answers
 * one 409 for all four rather than confirming which bookings exist.
 */
export async function cancelBooking(
  prisma: PrismaHandle,
  bookingId: string,
  userId: string,
  now: Date,
): Promise<BookingRecord | null> {
  const rows = await prisma.$queryRaw<RawBookingRow[]>`
    WITH revoked AS (
      UPDATE bookings
         SET status = 'cancelled',
             cancelled_at = ${now}
       WHERE id = ${bookingId}::uuid
         AND user_id = ${userId}::uuid
         AND status = 'confirmed'
         AND EXISTS (
           SELECT 1 FROM events WHERE events.id = bookings.event_id AND events.starts_at > ${now}
         )
      RETURNING id, event_id, user_id, tickets, total_paise, status, booked_at, cancelled_at
    ), restored AS (
      UPDATE events
         SET seats_available = events.seats_available + revoked.tickets
        FROM revoked
       WHERE events.id = revoked.event_id
      RETURNING events.id
    )
    SELECT revoked.id, revoked.event_id, events.code, revoked.user_id, revoked.tickets,
           revoked.total_paise, revoked.status, revoked.booked_at, revoked.cancelled_at
      FROM revoked
      JOIN restored ON restored.id = revoked.event_id
      JOIN events ON events.id = revoked.event_id
  `;

  const row = rows[0];
  return row === undefined ? null : toBookingRecord(row);
}

/** The HTTP driver hands timestamps back as text; the API promises ISO, so normalise once. */
export function toBookingRecord(row: RawBookingRow): BookingRecord {
  return {
    id: row.id,
    eventId: row.event_id,
    eventCode: row.code,
    userId: row.user_id,
    tickets: Number(row.tickets),
    totalPaise: Number(row.total_paise),
    status: row.status === "cancelled" ? "cancelled" : "confirmed",
    bookedAt: toInstant(row.booked_at),
    cancelledAt: row.cancelled_at === null ? null : toInstant(row.cancelled_at),
  };
}

function toInstant(value: Date | string): Date {
  return value instanceof Date ? value : new Date(value);
}
