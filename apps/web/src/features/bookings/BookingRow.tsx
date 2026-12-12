import type { BookingWithEvent } from "../../api/types";
import { formatINR, formatIST } from "../../lib/format";
import { StatusPill } from "./StatusPill";

/** `1 ticket`, `2 tickets` — the plural rule lives here, not in the JSX. */
function ticketCopy(tickets: number): string {
  return tickets === 1 ? "1 ticket" : `${tickets} tickets`;
}

/** §7.3: one row — event, code chip, IST start and venue, seats, total, status. */
export function BookingRow({ booking }: { booking: BookingWithEvent }) {
  const event = booking.event;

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
          <StatusPill status={booking.status} />
        </div>

        <p className="mt-1 text-sm text-muted">
          <span>{formatIST(event.startsAt)}</span>
          <span aria-hidden="true"> · </span>
          <span>{event.venue}</span>
        </p>

        <p className="mt-1 text-sm text-muted">
          <span>{ticketCopy(booking.tickets)}</span>
          <span aria-hidden="true"> · </span>
          <span className="font-medium text-ink">{formatINR(booking.totalPaise)}</span>
        </p>
      </div>
    </li>
  );
}
