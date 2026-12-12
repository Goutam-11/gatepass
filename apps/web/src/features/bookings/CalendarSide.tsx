import { useState } from "react";
import { Link } from "react-router";
import type { BookingEvent, BookingWithEvent } from "../../api/types";
import { ChevronRightIcon, PinIcon } from "../../components/icons";
import { formatINR, formatShortDate } from "../../lib/format";
import { placeholderClass } from "../../lib/placeholder";
import { cancelState, ticketCopy } from "./bookingState";
import { categoryFor, clockOf, dotClass } from "./calendar";
import { StatusPill } from "./StatusPill";

export type CalendarSideProps = {
  /** The booking whose chip is selected; null when the month holds none. */
  selected: BookingWithEvent | null;
  /** The soonest confirmed booking after today, across the page on screen. */
  next: BookingWithEvent | null;
  onCancel(bookingId: string): void;
  cancellingId: string | null | undefined;
  errorFor(bookingId: string): string | null;
};

/**
 * The calendar's right column: the prototype's selected-booking card over the
 * Next up row. Both halves render only when they have something to say, so an
 * empty month never leaves an empty card behind.
 */
export function CalendarSide({ selected, next, onCancel, cancellingId, errorFor }: CalendarSideProps) {
  return (
    <aside className="cal-side" aria-label="Booking details">
      {selected === null ? null : (
        <SelectedBooking
          booking={selected}
          onCancel={onCancel}
          cancelling={cancellingId === selected.id}
          error={errorFor(selected.id)}
        />
      )}

      {next === null ? null : <NextUp booking={next} />}
    </aside>
  );
}

type SelectedBookingProps = {
  booking: BookingWithEvent;
  onCancel(bookingId: string): void;
  cancelling: boolean;
  error: string | null;
};

/**
 * The full stub in the panel: artwork or the category stand-in, the status
 * pill, the title, the clock and venue, the Code/Tickets/Paid facts, and the
 * two actions. Cancel follows the same decision the row uses, so a cancelled,
 * started or eventless booking offers no button.
 */
function SelectedBooking({ booking, onCancel, cancelling, error }: SelectedBookingProps) {
  const event: BookingEvent | null = booking.event ?? null;
  const state = cancelState(booking, event);

  return (
    <>
      <p className="eyebrow">
        {event === null ? "Selected" : `Selected · ${formatShortDate(event.startsAt)}`}
      </p>

      <article className="side-card">
        <PanelArt event={event} />

        <div className="side-body">
          <StatusPill status={booking.status} />

          <h3>{event === null ? "This event was removed." : event.name}</h3>

          {event === null ? null : (
            <p className="meta">
              <time dateTime={event.startsAt}>{clockOf(event.startsAt)}</time>
              {" · "}
              <span className="inline-flex items-center gap-1">
                <PinIcon className="size-3.5 shrink-0" />
                {event.venue}
              </span>
            </p>
          )}

          <dl className="side-facts">
            <div>
              <dt>Code</dt>
              <dd className="font-mono text-[0.6875rem] tracking-[0.04em]">{booking.eventCode}</dd>
            </div>
            <div>
              <dt>Tickets</dt>
              <dd>{ticketCopy(booking.tickets)}</dd>
            </div>
            <div>
              <dt>Paid</dt>
              <dd>{formatINR(booking.totalPaise)}</dd>
            </div>
          </dl>

          <div className="side-actions">
            {event === null ? null : (
              <Link to={`/events/${booking.eventId}`} className="btn btn-ghost btn-sm">
                View event
              </Link>
            )}

            {state.kind === "open" ? (
              <button
                type="button"
                onClick={() => onCancel(booking.id)}
                disabled={cancelling}
                className="btn btn-ghost btn-sm"
              >
                Cancel
              </button>
            ) : null}
          </div>

          {state.kind === "open" && state.startsIn !== null ? (
            <p className="text-[0.75rem] text-muted tabular">{state.startsIn}</p>
          ) : null}

          {state.kind === "cancelled" ? (
            <p className="text-[0.8125rem] text-muted tabular">{state.copy}</p>
          ) : null}

          {state.kind === "started" ? (
            <p className="text-[0.8125rem] text-muted">Event has started</p>
          ) : null}

          {error === null ? null : (
            <p role="alert" className="text-[0.75rem] text-danger">
              {error}
            </p>
          )}
        </div>
      </article>
    </>
  );
}

/**
 * The panel's artwork: the event photograph when there is one, otherwise the
 * same deterministic category stand-in the dashboard uses, so a broken or
 * missing URL never shows a broken-image icon in the card.
 */
function PanelArt({ event }: { event: BookingEvent | null }) {
  const [broken, setBroken] = useState(false);
  const showImage = event?.imageUrl !== null && event?.imageUrl !== undefined && !broken;

  return (
    <div className="relative aspect-video w-full overflow-hidden bg-surface-2">
      {showImage && event !== null ? (
        <img
          src={event.imageUrl ?? ""}
          alt=""
          onError={() => setBroken(true)}
          className="absolute inset-0 h-full w-full object-cover"
        />
      ) : (
        <div
          aria-hidden="true"
          className={`absolute inset-0 ${
            event === null ? "art-other" : placeholderClass(categoryFor(event.code))
          }`}
        />
      )}
    </div>
  );
}

/** The prototype's Next up row: one link to the event, with its date and clock. */
function NextUp({ booking }: { booking: BookingWithEvent }) {
  const event = booking.event;
  if (event === undefined) {
    return null;
  }

  return (
    <div className="side-next">
      <p className="eyebrow">Next up</p>
      <Link to={`/events/${booking.eventId}`} className="side-next-row">
        <span className={dotClass(categoryFor(event.code))} aria-hidden="true" />
        <span className="min-w-0">
          <strong>{event.name}</strong>
          <small>
            <time dateTime={event.startsAt}>
              {formatShortDate(event.startsAt)} · {clockOf(event.startsAt)}
            </time>
          </small>
        </span>
        <ChevronRightIcon />
      </Link>
    </div>
  );
}
