import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router";
import { bookingsApi } from "../../api/bookings";
import { useAuth } from "../../auth/AuthContext";
import { formatINR } from "../../lib/format";

/**
 * One read of the viewer's own bookings — the same call My bookings makes,
 * because the API has no per-event endpoint. It is large enough for a normal
 * customer's history; the event filter happens on the client.
 */
const BOOKINGS_PAGE_SIZE = 48;

/**
 * What the signed-in visitor already holds for this event, above the stepper.
 * Only confirmed bookings count: a cancelled row no longer holds seats, and a
 * booking for another event is not this event's. A second booking is a second
 * row on the server, so the copy states the history and never suggests the
 * totals merge.
 *
 * The panel paints immediately and this line appears when the read resolves;
 * pending or failed, it renders nothing — the panel's job is booking, not
 * reporting. The key sits under ["bookings"] so the panel's post-booking
 * invalidation refreshes it, and it never equals the list's page-size keys.
 */
export function ExistingBookings({ eventId }: { eventId: string }) {
  const { session } = useAuth();
  const query = useQuery({
    queryKey: ["bookings", "event", eventId],
    queryFn: () => bookingsApi.mine(1, BOOKINGS_PAGE_SIZE),
    enabled: session !== null,
  });

  if (query.data === undefined) {
    return null;
  }

  const mine = query.data.data.filter(
    (booking) => booking.eventId === eventId && booking.status === "confirmed",
  );

  if (mine.length === 0) {
    return null;
  }

  const tickets = mine.reduce((total, booking) => total + booking.tickets, 0);
  const paidPaise = mine.reduce((total, booking) => total + booking.totalPaise, 0);

  return (
    <div className="rounded-[var(--radius-control)] border border-line bg-surface-2 px-3 py-2">
      <p className="text-[0.8125rem] leading-snug font-medium text-ink-2">
        <span>
          {`You already have ${tickets === 1 ? "1 ticket" : `${tickets} tickets`} for this event`}
        </span>
        <span className="text-muted tabular">{` · ${formatINR(paidPaise)} paid`}</span>
      </p>
      <Link
        to="/bookings"
        className="mt-1 inline-flex min-h-6 items-center text-[0.75rem] font-semibold text-accent hover:underline"
      >
        View in My bookings
      </Link>
    </div>
  );
}
