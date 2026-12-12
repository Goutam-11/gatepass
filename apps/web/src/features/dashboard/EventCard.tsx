import type { EventDto } from "../../api/types";
import { formatINR, formatIST, isStarted } from "../../lib/format";
import { EventImage } from "./EventImage";
import { LockIcon } from "../../components/icons";

export type EventCardProps = {
  event: EventDto;
  onBook(event: EventDto): void;
  /** Stagger index for the grid entrance; 0 hides the delay. */
  index?: number;
};

/**
 * §7.1's card, cut like a ticket stub: artwork with the date stamped on it, the
 * title block, a perforation, then the stub that carries price, scarcity and
 * one action. Sold out and started events stay in the list — the button carries
 * the reason and reads as blocked, never as a grey ghost.
 */
export function EventCard({ event, onBook, index = 0 }: EventCardProps) {
  const soldOut = event.seatsAvailable === 0;
  const closed = isStarted(event.startsAt);
  const blocked = soldOut || closed;
  const delay = index > 0 && index <= 6 ? ` rise-in-${index}` : "";

  return (
    <article
      className={`card group flex h-full flex-col overflow-hidden transition-[transform,box-shadow,border-color] duration-300 ease-[var(--ease-soft)] hover:-translate-y-[3px] hover:border-line-strong hover:shadow-[var(--shadow-lift)]${delay}`}
    >
      <EventImage event={event} />

      <div className="flex flex-1 flex-col gap-1 px-4 pt-3.5 pb-3">
        <h2 className="card-title">{event.name}</h2>
        <p className="text-[0.78125rem] leading-snug text-muted">{event.venue}</p>
        <p className="text-[0.78125rem] leading-snug text-muted">
          <time dateTime={event.startsAt}>{formatIST(event.startsAt)}</time>
        </p>
      </div>

      <div className="perf" aria-hidden="true" />

      <div className="mt-auto flex items-center justify-between gap-3 px-4 pt-3 pb-3.5">
        <div className="min-w-0">
          <p className="font-display text-[1.0625rem] leading-tight font-semibold tracking-[-0.02em] tabular">
            {formatINR(event.pricePaise)}
          </p>
          <p
            className={`mt-0.5 text-[0.71875rem] tabular ${
              soldOut ? "font-semibold text-danger" : "text-muted"
            }`}
          >
            {`${event.seatsAvailable} of ${event.seatsTotal} seats left`}
          </p>
        </div>

        <button
          type="button"
          disabled={blocked}
          onClick={() => onBook(event)}
          className={blocked ? "btn btn-sm btn-blocked" : "btn btn-sm btn-primary"}
        >
          {blocked ? <LockIcon className="size-3.5" /> : null}
          {soldOut ? "Sold out" : closed ? "Booking closed" : "Book tickets"}
        </button>
      </div>
    </article>
  );
}
