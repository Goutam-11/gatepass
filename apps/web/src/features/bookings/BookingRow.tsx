import type { BookingEvent, BookingWithEvent } from "../../api/types";
import { PinIcon, TicketIcon } from "../../components/icons";
import { formatINR, formatIST } from "../../lib/format";
import { BookingAction } from "./BookingAction";
import { StatusPill } from "./StatusPill";

/** `1 ticket`, `2 tickets` — the plural rule lives here, not in the JSX. */
function ticketCopy(tickets: number): string {
  return tickets === 1 ? "1 ticket" : `${tickets} tickets`;
}

/**
 * The stub's colour block. The booking wire type carries no category, so the
 * tint is derived deterministically from the event code instead — the same
 * brand strip as the dashboard artwork, static class strings so Tailwind keeps
 * them, and the same event always looks the same.
 */
const TINTS = [
  "bg-accent-soft text-accent-strong",
  "bg-peri-soft text-teal",
  "bg-lime-soft text-teal",
  "bg-orange-soft text-warning",
  "bg-surface-2 text-ink-2",
] as const;

function tintFor(code: string): string {
  let index = 0;
  for (const character of code) {
    index = (index + character.charCodeAt(0)) % TINTS.length;
  }

  return TINTS[index] ?? TINTS[0];
}

export type BookingRowProps = {
  booking: BookingWithEvent;
  onCancel?: (() => void) | undefined;
  cancelling?: boolean;
  error?: string | null;
};

/**
 * §7.3: one row, cut like a ticket stub — the tinted thumbnail, the code chip,
 * the event and its date/venue, the seats and the total, the status pill, and
 * the action column across a dashed tear. A cancelled stub is retired to the
 * canvas and dimmed, never hidden: the receipt still has to read.
 */
export function BookingRow({ booking, onCancel, cancelling, error }: BookingRowProps) {
  // The wire type says the event is always included; a deleted or half-read row
  // must still paint instead of throwing (§7.5 "Deleted event").
  const event: BookingEvent | null = booking.event ?? null;
  const cancelled = booking.status === "cancelled";
  const tint = tintFor(event?.code ?? booking.eventCode);

  return (
    <li
      data-testid="booking-row"
      className={`card overflow-hidden transition-[transform,box-shadow,border-color] duration-300 ease-[var(--ease-soft)] ${
        cancelled
          ? "border-line/70 bg-canvas/60"
          : "hover:-translate-y-[2px] hover:border-line-strong hover:shadow-[var(--shadow-lift)]"
      }`}
    >
      <div className="flex flex-col gap-4 p-4 sm:flex-row sm:items-center sm:gap-5">
        <div className="flex min-w-0 flex-1 items-start gap-3.5">
          <span
            aria-hidden="true"
            className={`grid size-14 shrink-0 place-items-center rounded-[var(--radius-control)] border border-line ${tint} ${
              cancelled ? "opacity-55" : ""
            }`}
          >
            <TicketIcon className="size-5" />
          </span>

          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <p
                className={`truncate font-display text-[1.0625rem] leading-tight font-semibold tracking-[-0.02em] ${
                  cancelled ? "text-ink-2" : "text-ink"
                }`}
              >
                {event === null ? "This event was removed." : event.name}
              </p>

              <span className="rounded-[var(--radius-sm)] border border-line bg-surface-2 px-1.5 py-0.5 font-mono text-[0.6875rem] tracking-[0.04em] text-muted">
                {booking.eventCode}
              </span>

              <StatusPill status={booking.status} />
            </div>

            {event === null ? null : (
              <p className="mt-1.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[0.8125rem] leading-snug text-muted">
                <time dateTime={event.startsAt}>{formatIST(event.startsAt)}</time>
                <span aria-hidden="true">·</span>
                <span className="inline-flex items-center gap-1">
                  <PinIcon className="size-3.5 shrink-0" />
                  {event.venue}
                </span>
              </p>
            )}

            <p className="mt-1.5 flex flex-wrap items-baseline gap-x-2 gap-y-0.5 text-[0.8125rem] text-muted">
              <span className="tabular">{ticketCopy(booking.tickets)}</span>
              <span aria-hidden="true">·</span>
              <span className="font-display text-[0.9375rem] font-semibold tracking-[-0.015em] text-ink tabular">
                {formatINR(booking.totalPaise)}
              </span>
            </p>
          </div>
        </div>

        <div className="shrink-0 border-t border-dashed border-line pt-3 sm:border-t-0 sm:border-l sm:pt-0 sm:pl-5">
          <BookingAction
            booking={booking}
            event={event}
            onCancel={onCancel}
            cancelling={cancelling}
            error={error}
          />
        </div>
      </div>
    </li>
  );
}
