import type { EventDto } from "../api/types";
import { absoluteUrl, type RouteMeta } from "./documentMeta";
import { formatINR, formatIST, isStarted } from "./format";

/**
 * The event page's shareable facts, built from the DTO and a supplied "now".
 *
 * Pure on purpose: `now` is a parameter rather than `new Date()` inside, so a
 * spec can pin the booking window and the same event always produces the same
 * JSON. The API has no cancelled or moved status, so `eventStatus` is always
 * `EventScheduled`; whether a seat can still be bought is the offer's
 * `availability`, which also closes when the event has started.
 */
export function eventPageTitle(event: EventDto): string {
  return `${event.name} in ${event.city} · Gatepass`;
}

export function eventPageDescription(event: EventDto): string {
  return `${formatIST(event.startsAt)} at ${event.venue}. ${formatINR(
    event.pricePaise,
  )} per seat, free cancellation before the event starts.`;
}

export function buildEventJsonLd(
  event: EventDto,
  now: Date,
): Record<string, unknown> {
  const url = absoluteUrl(`/events/${event.id}`);
  const bookable = event.seatsAvailable > 0 && !isStarted(event.startsAt, now);

  return {
    "@context": "https://schema.org",
    "@type": "Event",
    name: event.name,
    startDate: event.startsAt,
    url,
    description: eventPageDescription(event),
    eventStatus: "https://schema.org/EventScheduled",
    eventAttendanceMode: "https://schema.org/OfflineEventAttendanceMode",
    ...(event.imageUrl === null ? {} : { image: event.imageUrl }),
    location: {
      "@type": "Place",
      name: event.venue,
      address: {
        "@type": "PostalAddress",
        addressLocality: event.city,
        addressCountry: "IN",
      },
    },
    offers: {
      "@type": "Offer",
      url,
      price: event.pricePaise / 100,
      priceCurrency: "INR",
      availability: bookable
        ? "https://schema.org/InStock"
        : "https://schema.org/SoldOut",
      validFrom: event.createdAt,
    },
  };
}

/** The descriptor an event page hands to `useDocumentMeta`. */
export function eventRouteMeta(event: EventDto, now: Date): RouteMeta {
  return {
    title: eventPageTitle(event),
    description: eventPageDescription(event),
    path: `/events/${event.id}`,
    type: "article",
    jsonLd: buildEventJsonLd(event, now),
  };
}
