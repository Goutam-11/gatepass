import { useState } from "react";
import type { EventDto } from "../../api/types";
import { formatINR, formatIST, formatISTDay, isStarted } from "../../lib/format";
import { placeholderClass, placeholderLabel } from "../../lib/placeholder";

export type EventCardProps = {
  event: EventDto;
  onBook(event: EventDto): void;
};

/**
 * §7.1's card: 16:9 image (D30), eyebrow, title, IST meta, price, scarcity and
 * one action. Sold out and started events stay in the list — the button carries
 * the reason — and a sold-out event is never also "Booking closed".
 */
export function EventCard({ event, onBook }: EventCardProps) {
  const soldOut = event.seatsAvailable === 0;
  const closed = isStarted(event.startsAt);

  return (
    <article className="flex flex-col overflow-hidden rounded-card border border-line bg-surface">
      <EventImage event={event} />

      <div className="flex flex-1 flex-col gap-2 p-4">
        <p className="text-xs font-medium tracking-wide text-muted">
          {`${formatISTDay(event.startsAt)} · ${cityOf(event.venue)}`}
        </p>
        <h2 className="text-base font-semibold text-ink">{event.name}</h2>
        <p className="text-sm text-muted">{`${formatIST(event.startsAt)} · ${event.venue}`}</p>

        <div className="mt-auto flex flex-wrap items-baseline justify-between gap-2 pt-2">
          <span className="text-sm font-semibold text-ink">{formatINR(event.pricePaise)}</span>
          <span className="text-xs text-muted">
            {`${event.seatsAvailable} of ${event.seatsTotal} seats left`}
          </span>
        </div>

        <button
          type="button"
          disabled={soldOut || closed}
          onClick={() => onBook(event)}
          className={
            soldOut || closed
              ? "btn w-full cursor-not-allowed px-3 py-2 text-muted"
              : "btn w-full bg-ink px-3 py-2 text-white hover:bg-ink/85"
          }
        >
          {soldOut ? "Sold out" : closed ? "Booking closed" : "Book tickets"}
        </button>
      </div>
    </article>
  );
}

/** D30: the placeholder fills the same 16:9 box, so a broken image never shifts the grid. */
function EventImage({ event }: { event: EventDto }) {
  const [broken, setBroken] = useState(false);
  const showImage = event.imageUrl !== null && !broken;

  return (
    <div className="relative aspect-video w-full overflow-hidden bg-surface">
      {showImage ? (
        <img
          src={event.imageUrl ?? ""}
          alt=""
          onError={() => setBroken(true)}
          className="absolute inset-0 h-full w-full object-cover"
        />
      ) : (
        <div
          className={`absolute inset-0 flex items-center justify-center ${placeholderClass(event.category)}`}
        >
          <span className="text-xs font-semibold tracking-[0.3em] text-white/90 uppercase">
            {placeholderLabel(event.category)}
          </span>
        </div>
      )}
    </div>
  );
}

/** "Jawahar Kala Kendra, Jaipur" → "Jaipur"; a single-part venue stands in for the city. */
function cityOf(venue: string): string {
  const parts = venue
    .split(",")
    .map((part) => part.trim())
    .filter((part) => part.length > 0);

  return parts.at(-1) ?? venue;
}
