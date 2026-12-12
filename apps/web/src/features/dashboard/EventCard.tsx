import { Link } from "react-router";
import type { EventDto } from "../../api/types";
import { LockIcon } from "../../components/icons";
import { formatINR, formatIST, isStarted } from "../../lib/format";
import { EventImage } from "./EventImage";

export type EventCardProps = {
  event: EventDto;
  /** The page owns the gate: signed-out bookers go to login, the rest to the event. */
  onBook(event: EventDto): void;
  /** Stagger index for the grid entrance; 0 hides the delay. */
  index?: number;
};

/**
 * §7.1's card, cut like a ticket stub: the sleeve (artwork, title, venue, time)
 * links to the event page, then the perforation, then the stub that carries
 * price, scarcity and one action. Sold out and started events stay in the list
 * — the button carries the reason and reads as blocked, never as a grey ghost.
 */
export function EventCard({ event, onBook, index = 0 }: EventCardProps) {
  const soldOut = event.seatsAvailable === 0;
  const closed = isStarted(event.startsAt);
  const blocked = soldOut || closed;
  const label = soldOut ? "Sold out" : closed ? "Booking closed" : "Book tickets";
  const delay = index > 0 && index <= 6 ? ` rise-in-${index}` : "";

  return (
    <article className={`ticket h-full${blocked ? " ticket-off" : ""}${delay}`}>
      <Link
        to={`/events/${event.id}`}
        className="ticket-link"
        aria-label={`${event.name} — view event`}
      >
        <EventImage event={event} />

        <div className="ticket-body">
          <h3>{event.name}</h3>
          <p className="text-[0.78125rem] leading-snug text-muted">{event.venue}</p>
          <p className="text-[0.78125rem] leading-snug text-muted">
            <time dateTime={event.startsAt}>{formatIST(event.startsAt)}</time>
          </p>
        </div>
      </Link>

      <div className="perf-line" aria-hidden="true" />

      <div className="ticket-foot">
        <div className="min-w-0">
          <strong className="ticket-price">{formatINR(event.pricePaise)}</strong>
          <span
            className={soldOut ? "ticket-scarcity ticket-scarcity-zero" : "ticket-scarcity"}
          >
            {`${event.seatsAvailable} of ${event.seatsTotal} seats left`}
          </span>
        </div>

        <button
          type="button"
          disabled={blocked}
          onClick={() => onBook(event)}
          className={
            blocked ? "btn btn-sm btn-blocked btn-ticket-sm" : "btn btn-sm btn-primary btn-ticket-sm"
          }
        >
          {blocked ? <LockIcon /> : null}
          {label}
        </button>
      </div>
    </article>
  );
}
