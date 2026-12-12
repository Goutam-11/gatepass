import { useState } from "react";
import type { EventDto } from "../../api/types";
import { CATEGORY_LABELS } from "../../api/types";
import { CalendarIcon, ExternalLinkIcon, PinIcon } from "../../components/icons";
import { formatINR, formatIST, formatISTDay } from "../../lib/format";
import { placeholderClass } from "../../lib/placeholder";

/**
 * The main column of the event page: the photograph with its stamped date,
 * then everything the DTO can actually support — category and code, the title,
 * the IST start and the venue (there is no doors field on the wire, so the row
 * carries two facts, not three), derived prose, two booking-fact cards, the
 * venue block and the organiser block.
 *
 * The organiser's name and biography are not in the event DTO, so the card
 * names no person and makes no claim: it says who sells the tickets, which the
 * product can stand behind.
 */
export function EventMain({ event }: { event: EventDto }) {
  const [broken, setBroken] = useState(false);
  const showImage = event.imageUrl !== null && !broken;
  const [day, month] = formatISTDay(event.startsAt).split(" ");
  const categoryLabel = CATEGORY_LABELS[event.category];
  const mapsUrl = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(event.venue)}`;

  return (
    <>
      <figure className="event-hero">
        {showImage ? (
          <img
            src={event.imageUrl ?? ""}
            alt=""
            onError={() => setBroken(true)}
          />
        ) : (
          <div className={`absolute inset-0 ${placeholderClass(event.category)}`} aria-hidden="true" />
        )}

        <span className="date-stamp date-stamp-big">
          <b>{day}</b>
          <small>{month}</small>
        </span>

        <figcaption className="event-hero-tag">{categoryLabel}</figcaption>
      </figure>

      <p className="eyebrow">{`${categoryLabel} · ${event.code}`}</p>
      <h1 className="event-title">{event.name}</h1>

      <div className="event-meta">
        <span>
          <CalendarIcon />
          <time dateTime={event.startsAt}>{formatIST(event.startsAt)}</time>
          <span>IST</span>
        </span>
        <span>
          <PinIcon />
          {event.venue}
        </span>
      </div>

      <div className="prose">
        <p>
          {`${event.name} is a ${categoryLabel.toLowerCase()} at ${event.venue}, starting ${formatIST(event.startsAt)} IST.`}
        </p>
        <p>
          {`${event.seatsAvailable} of ${event.seatsTotal} seats are left at ${formatINR(event.pricePaise)} each. Book here and the pass appears in My bookings; cancel before the event starts and the seats go back on sale.`}
        </p>
      </div>

      <div className="info-grid">
        <div className="info-card">
          <h3>What&apos;s included</h3>
          <ul>
            <li>Instant confirmation</li>
            <li>A pass in My bookings</li>
            <li>Up to 10 tickets per booking</li>
          </ul>
        </div>

        <div className="info-card">
          <h3>Good to know</h3>
          <ul>
            <li>Free cancellation before the event starts</li>
            <li>All fees included — the ticket price is the full price</li>
            <li>Seats are released back on sale if you cancel</li>
          </ul>
        </div>
      </div>

      <div className="venue-card">
        <div className="col-span-full">
          <iframe
            src={`https://maps.google.com/maps?q=${encodeURIComponent(event.venue)}&z=15&output=embed`}
            title={`Map of ${event.venue}`}
            loading="lazy"
            referrerPolicy="no-referrer-when-downgrade"
            className="block aspect-[16/9] w-full rounded-[0.75rem] border-0"
          />
          <p className="meta mt-1.5">Maps loads from Google.</p>
        </div>

        <div className="col-span-full">
          <p className="eyebrow">Venue</p>
          <h3>{event.venue}</h3>
          <a
            className="btn btn-ghost btn-sm"
            href={mapsUrl}
            target="_blank"
            rel="noreferrer"
          >
            <ExternalLinkIcon className="size-4" />
            Open in Maps
          </a>
        </div>
      </div>

      <div className="org-card">
        <span className="avatar" aria-hidden="true">
          GP
        </span>
        <div>
          <p className="eyebrow">Organiser</p>
          <strong>Event organiser</strong>
          <span className="meta">Listed and sold through Gatepass</span>
        </div>
      </div>
    </>
  );
}
