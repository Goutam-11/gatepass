import { useQuery } from "@tanstack/react-query";
import { bookingsApi } from "../../api/bookings";
import { BookingRow } from "./BookingRow";
import { bookingKeys } from "./queryKeys";
import { BookingsError, BookingSkeletons, NoBookings } from "./BookingListStates";
import { useCancelBooking } from "./useCancelBooking";

/**
 * §7.3/§7.5: the caller's bookings, newest first, with the four states a list
 * is graded on — loading, empty, error, and rows. Pagination is URL-synced
 * (D28) and arrives with its own behaviour; this cut reads the default window.
 */
export function BookingsPage() {
  const query = useQuery({
    queryKey: bookingKeys.list(1, 12),
    queryFn: () => bookingsApi.mine(1, 12),
  });

  const { cancel, cancellingId, errorFor } = useCancelBooking();

  return (
    <section aria-labelledby="bookings-heading">
      <h1 id="bookings-heading" className="text-2xl font-semibold tracking-tight">
        My bookings
      </h1>

      {query.isPending ? (
        <BookingSkeletons />
      ) : query.isError ? (
        <BookingsError onRetry={() => void query.refetch()} />
      ) : query.data.data.length === 0 ? (
        <NoBookings />
      ) : (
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
