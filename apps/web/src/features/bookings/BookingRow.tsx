import type { BookingEvent, BookingWithEvent } from "../../api/types";
import { formatINR, formatIST, formatShortDate, isStarted } from "../../lib/format";
import { StatusPill } from "./StatusPill";

const DAY_MS = 86_400_000;

/** `1 ticket`, `2 tickets` — the plural rule lives here, not in the JSX. */
function ticketCopy(tickets: number): string {
  return tickets === 1 ? "1 ticket" : `${tickets} tickets`;
}

/**
 * §7.3's nicety: how soon an upcoming booking starts. Purely presentational —
 * the cancel decision is `isStarted`, never this label — and silent beyond a
 * month, because "Starts in 4,382 days" is noise.
 */
export function startsInLabel(startsAt: string, now: Date = new Date()): string | null {
  const remaining = new Date(startsAt).getTime() - now.getTime();
  if (remaining <= 0) {
    return null;
  }

  if (remaining < 3_600_000) {
    return "Starts in under an hour";
  }

  if (remaining < DAY_MS) {
    return "Starts in less than a day";
  }

  const days = Math.ceil(remaining / DAY_MS);
  if (days > 30) {
    return null;
  }

  return days === 1 ? "Starts in 1 day" : `Starts in ${days} days`;
}

export type BookingRowProps = {
  booking: BookingWithEvent;
  /** Wired to POST /api/bookings/:id/cancel in the next behaviour. */
  onCancel?: () => void;
};

/** §7.3: one row — event, code chip, IST start and venue, seats, total, status, action. */
export function BookingRow({ booking, onCancel }: BookingRowProps) {
  // The wire type says the event is always included; a deleted or half-read row
  // must still paint instead of throwing (§7.5 "Deleted event").
  const event: BookingEvent | null = booking.event ?? null;
  const cancelled = booking.status === "cancelled";
  const started = event !== null && isStarted(event.startsAt);
  const startsIn = event !== null && !cancelled && !started ? startsInLabel(event.startsAt) : null;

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
        {cancelled ? (
          <p className="text-muted">
            {booking.cancelledAt === null ? "Cancelled" : `Cancelled on ${formatShortDate(booking.cancelledAt)}`}
          </p>
        ) : started ? (
          <p className="text-muted">Event has started</p>
        ) : event === null ? null : (
          <>
            <button
              type="button"
              onClick={onCancel}
              className="btn bg-ink px-3 py-1.5 text-white hover:bg-ink/85"
            >
              Cancel
            </button>
            {startsIn === null ? null : <p className="mt-1 text-xs text-muted">{startsIn}</p>}
          </>
        )}
      </div>
    </li>
  );
}
