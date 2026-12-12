import type { BookingEvent, BookingWithEvent } from "../../api/types";
import { formatINR, formatIST } from "../../lib/format";
import { BookingAction } from "./BookingAction";
import { StatusPill } from "./StatusPill";

/** `1 ticket`, `2 tickets` — the plural rule lives here, not in the JSX. */
function ticketCopy(tickets: number): string {
  return tickets === 1 ? "1 ticket" : `${tickets} tickets`;
}

export type BookingRowProps = {
  booking: BookingWithEvent;
  onCancel?: (() => void) | undefined;
  cancelling?: boolean;
  error?: string | null;
};

/** §7.3: one row — event, code chip, IST start and venue, seats, total, status, action. */
export function BookingRow({ booking, onCancel, cancelling, error }: BookingRowProps) {
  // The wire type says the event is always included; a deleted or half-read row
  // must still paint instead of throwing (§7.5 "Deleted event").
  const event: BookingEvent | null = booking.event ?? null;

  return (
    <li
      data-testid="booking-row"
      className="flex flex-col gap-4 px-4 py-4 sm:flex-row sm:items-center sm:justify-between"
    >
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-2">
          <p className="truncate font-medium text-ink">
            {event === null ? "This event was removed." : event.name}
          </p>
          <span className="rounded border border-line bg-canvas px-1.5 py-0.5 font-mono text-[11px] text-muted">
            {booking.eventCode}
          </span>
          <StatusPill status={booking.status} />
        </div>

        {event === null ? null : (
          <p className="mt-1 text-sm text-muted">
            <span>{formatIST(event.startsAt)}</span>
            <span aria-hidden="true"> · </span>
            <span>{event.venue}</span>
          </p>
        )}

        <p className="mt-1 text-sm text-muted">
          <span>{ticketCopy(booking.tickets)}</span>
          <span aria-hidden="true"> · </span>
          <span className="font-medium text-ink">{formatINR(booking.totalPaise)}</span>
        </p>
      </div>

      <div className="shrink-0 text-sm sm:text-right">
        <BookingAction
          booking={booking}
          event={event}
          onCancel={onCancel}
          cancelling={cancelling}
          error={error}
        />
      </div>
    </li>
  );
}
