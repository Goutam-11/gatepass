import type { BookingWithEvent } from "../../api/types";
import { BookingRow } from "./BookingRow";

export type BookingListProps = {
  bookings: BookingWithEvent[];
  onCancel: (bookingId: string) => void;
  cancellingId: string | null | undefined;
  errorFor: (bookingId: string) => string | null;
};

/**
 * The rows themselves, so the page only chooses which state to show. Each row
 * is its own stub on the canvas; a cancelled stub sorts in with the rest.
 */
export function BookingList({ bookings, onCancel, cancellingId, errorFor }: BookingListProps) {
  return (
    <ul className="mt-6 grid gap-3">
      {bookings.map((booking) => (
        <BookingRow
          key={booking.id}
          booking={booking}
          onCancel={() => onCancel(booking.id)}
          cancelling={cancellingId === booking.id}
          error={errorFor(booking.id)}
        />
      ))}
    </ul>
  );
}
