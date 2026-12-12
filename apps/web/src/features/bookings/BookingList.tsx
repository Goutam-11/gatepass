import type { BookingWithEvent } from "../../api/types";
import { BookingRow } from "./BookingRow";

export type BookingListProps = {
  bookings: BookingWithEvent[];
  /** Open the confirmation for this booking; the page owns the request. */
  onCancelRequest(booking: BookingWithEvent): void;
};

/**
 * The rows themselves, so the page only chooses which state to show. Each row
 * is its own stub on the canvas; a cancelled stub sorts in with the rest.
 */
export function BookingList({ bookings, onCancelRequest }: BookingListProps) {
  return (
    <ul className="mt-6 grid gap-3">
      {bookings.map((booking) => (
        <BookingRow
          key={booking.id}
          booking={booking}
          onCancel={() => onCancelRequest(booking)}
        />
      ))}
    </ul>
  );
}
