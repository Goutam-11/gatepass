-- An event that has bookings must not be deletable. The application already
-- refuses with 409 EVENT_HAS_BOOKINGS by checking for bookings inside the
-- DELETE, but that check is evaluated against the statement snapshot: a booking
-- committed between the snapshot and the row lock is invisible, and the old
-- ON DELETE CASCADE would then have erased it. The constraint decides, and the
-- database sees every committed booking.
ALTER TABLE "bookings" DROP CONSTRAINT "bookings_event_id_fkey";

ALTER TABLE "bookings" ADD CONSTRAINT "bookings_event_id_fkey"
  FOREIGN KEY ("event_id") REFERENCES "events"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
