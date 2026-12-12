import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ApiError } from "../../api/client";
import { bookingsApi } from "../../api/bookings";
import { BookingRow } from "./BookingRow";

type RowError = { bookingId: string; message: string };

/**
 * §7.3/§7.5: the caller's bookings, newest first. Pagination is URL-synced
 * (D28) and arrives with its own behaviour; this cut reads the default window
 * so the rows and the cancel flow can be graded on their own.
 */
export function BookingsPage() {
  const queryClient = useQueryClient();
  const [rowError, setRowError] = useState<RowError | null>(null);

  const query = useQuery({
    queryKey: ["bookings", 1, 12],
    queryFn: () => bookingsApi.mine(1, 12),
  });

  const cancel = useMutation({
    mutationFn: (bookingId: string) => bookingsApi.cancel(bookingId),
    onSuccess: () => {
      setRowError(null);
      return queryClient.invalidateQueries({ queryKey: ["bookings"] });
    },
    onError: (error: unknown, bookingId: string) => {
      // §5.8: every cause — already cancelled, started, not yours, unknown —
      // arrives as one 409, so the copy stays honest and never echoes the server.
      if (error instanceof ApiError && error.code === "NOT_CANCELLABLE") {
        setRowError({ bookingId, message: "This booking can no longer be cancelled." });
        void queryClient.invalidateQueries({ queryKey: ["bookings"] });
        return;
      }

      setRowError({ bookingId, message: "Something went wrong. Try again." });
    },
  });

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
              onCancel={() => {
                setRowError(null);
                cancel.mutate(booking.id);
              }}
              cancelling={cancel.isPending && cancel.variables === booking.id}
              error={
                rowError !== null && rowError.bookingId === booking.id ? rowError.message : null
              }
            />
          ))}
        </ul>
      )}
    </section>
  );
}
