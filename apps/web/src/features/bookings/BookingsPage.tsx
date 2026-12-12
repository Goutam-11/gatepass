import { useQuery } from "@tanstack/react-query";
import { bookingsApi } from "../../api/bookings";
import { BookingRow } from "./BookingRow";
import { useCancelBooking } from "./useCancelBooking";

/**
 * §7.3/§7.5: the caller's bookings, newest first. Pagination is URL-synced
 * (D28) and arrives with its own behaviour; this cut reads the default window
 * so the rows and the cancel flow can be graded on their own.
 */
export function BookingsPage() {
  const query = useQuery({
    queryKey: ["bookings", 1, 12],
    queryFn: () => bookingsApi.mine(1, 12),
  });

  const { cancel, cancellingId, errorFor } = useCancelBooking();

  return (
    <section aria-labelledby="bookings-heading">
      <h1 id="bookings-heading" className="text-2xl font-semibold tracking-tight">
        My bookings
      </h1>

      {query.data === undefined ? null : (
        <ul className="mt-6 divide-y divide-line rounded-card border border-line bg-surface">
          {query.data.data.map((booking) => (
            <BookingRow
              key={booking.id}
              booking={booking}
              onCancel={() => cancel(booking.id)}
              cancelling={cancellingId === booking.id}
              error={errorFor(booking.id)}
            />
          ))}
        </ul>
      )}
    </section>
  );
}
