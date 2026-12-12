import type { BookingWithEvent } from "../../api/types";
import { formatINR, formatIST } from "../../lib/format";

/** §7.3: one row — event, code chip, IST start and venue, seats, total, status. */
export function BookingRow({ booking }: { booking: BookingWithEvent }) {
  const event = booking.event;
  const cancelled = booking.status === "cancelled";

  return (
    <li
      data-testid="booking-row"
      className="flex flex-col gap-4 border-b border-line px-4 py-4 last:border-b-0 sm:flex-row sm:items-center sm:justify-between"
    >
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-2">
          <p className="truncate font-medium text-ink">{event.name}</p>
          <span className="rounded border border-line bg-canvas px-1.5 py-0.5 font-mono text-[11px] text-muted">
            {booking.eventCode}
          </span>
          <span
            className={
              cancelled
                ? "rounded-full border border-line px-2 py-0.5 text-xs text-muted"
                : "rounded-full border border-line bg-accent-soft px-2 py-0.5 text-xs text-success"
            }
          >
            {cancelled ? "Cancelled" : "Confirmed"}
          </span>
        </div>

        <p className="mt-1 text-sm text-muted">
          <span>{formatIST(event.startsAt)}</span>
          <span aria-hidden="true"> · </span>
          <span>{event.venue}</span>
        </p>

        <p className="mt-1 text-sm text-muted">
          <span>{booking.tickets === 1 ? "1 ticket" : `${booking.tickets} tickets`}</span>
          <span aria-hidden="true"> · </span>
          <span className="font-medium text-ink">{formatINR(booking.totalPaise)}</span>
        </p>
      </div>
    </li>
  );
}
