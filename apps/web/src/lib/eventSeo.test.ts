import { describe, expect, it } from "vitest";
import type { EventDto } from "../api/types";
import { SITE_ORIGIN } from "./documentMeta";
import {
  buildEventJsonLd,
  eventPageDescription,
  eventPageTitle,
  eventRouteMeta,
} from "./eventSeo";

/**
 * Everything here is a pure function of the event DTO and a supplied "now", so
 * the specs can pin the date, the price and the booking window without faking
 * a clock. That was the point of taking `now` as a parameter.
 */
const NOW = new Date("2027-01-01T00:00:00.000Z");

function makeEvent(overrides: Partial<EventDto> = {}): EventDto {
  return {
    id: "evt_neon",
    code: "GP-NEON",
    name: "Neon Nights: Synthwave Live",
    venue: "Jawahar Kala Kendra, Jaipur",
    city: "Jaipur",
    category: "concert",
    startsAt: "2027-02-14T13:30:00.000Z",
    pricePaise: 149_900,
    currency: "INR",
    imageUrl: "https://images.example.test/neon.jpg",
    seatsTotal: 240,
    seatsAvailable: 37,
    organizerId: "usr_organizer",
    createdAt: "2026-12-01T00:00:00.000Z",
    updatedAt: "2026-12-01T00:00:00.000Z",
    ...overrides,
  };
}

function findUndefined(value: unknown, path = "$"): string[] {
  if (value === undefined) {
    return [path];
  }

  if (Array.isArray(value)) {
    return value.flatMap((item, index) => findUndefined(item, `${path}[${index}]`));
  }

  if (value !== null && typeof value === "object") {
    return Object.entries(value).flatMap(([key, child]) =>
      findUndefined(child, `${path}.${key}`),
    );
  }

  return [];
}

describe("event SEO copy — what a search result and a preview should say", () => {
  it("titles the page with the event's own name and city", () => {
    const title = eventPageTitle(makeEvent());

    expect(title).toBe("Neon Nights: Synthwave Live in Jaipur · Gatepass");
  });

  it("describes the event from its date, venue and price, under 160 characters", () => {
    const description = eventPageDescription(makeEvent());

    expect(description).toContain("14 Feb 2027 · 7:00 PM");
    expect(description).toContain("Jawahar Kala Kendra, Jaipur");
    expect(description).toContain("₹1,499 per seat");
    expect(description).toContain("free cancellation before the event starts");
    expect(description.length).toBeLessThan(160);
  });
});

describe("event JSON-LD — dates, place, offers", () => {
  it("is an Event with a valid ISO start date and the event's absolute URL", () => {
    const jsonLd = buildEventJsonLd(makeEvent(), NOW);

    expect(jsonLd["@context"]).toBe("https://schema.org");
    expect(jsonLd["@type"]).toBe("Event");
    expect(jsonLd.name).toBe("Neon Nights: Synthwave Live");
    expect(jsonLd.url).toBe(`${SITE_ORIGIN}/events/evt_neon`);
    expect(jsonLd.eventStatus).toBe("https://schema.org/EventScheduled");

    const startDate = jsonLd.startDate as string;
    expect(new Date(startDate).toISOString()).toBe(startDate);
  });

  it("names the venue and the city as a Place, with India as the country", () => {
    const jsonLd = buildEventJsonLd(makeEvent(), NOW);
    const location = jsonLd.location as {
      "@type": string;
      name: string;
      address: { "@type": string; addressLocality: string; addressCountry: string };
    };

    expect(location["@type"]).toBe("Place");
    expect(location.name).toBe("Jawahar Kala Kendra, Jaipur");
    expect(location.address).toMatchObject({
      "@type": "PostalAddress",
      addressLocality: "Jaipur",
      addressCountry: "IN",
    });
  });

  it("converts paise to a numeric rupee price, never a string and never paise", () => {
    const jsonLd = buildEventJsonLd(makeEvent(), NOW);
    const offers = jsonLd.offers as {
      "@type": string;
      price: unknown;
      priceCurrency: string;
      availability: string;
      url: string;
    };

    expect(offers["@type"]).toBe("Offer");
    expect(offers.price).toBe(1499);
    expect(typeof offers.price).toBe("number");
    expect(offers.priceCurrency).toBe("INR");
    expect(offers.url).toBe(`${SITE_ORIGIN}/events/evt_neon`);
  });

  it("keeps paise that do not divide by 100 as a decimal number", () => {
    const jsonLd = buildEventJsonLd(makeEvent({ pricePaise: 149_950 }), NOW);
    const offers = jsonLd.offers as { price: number };

    expect(offers.price).toBe(1499.5);
  });

  it("says sold out when no seat is left, and in stock otherwise", () => {
    const soldOut = buildEventJsonLd(makeEvent({ seatsAvailable: 0 }), NOW);
    const inStock = buildEventJsonLd(makeEvent(), NOW);

    expect((soldOut.offers as { availability: string }).availability).toBe(
      "https://schema.org/SoldOut",
    );
    expect((inStock.offers as { availability: string }).availability).toBe(
      "https://schema.org/InStock",
    );
  });

  it("closes availability once the event has started", () => {
    const after = new Date("2027-03-01T00:00:00.000Z");
    const jsonLd = buildEventJsonLd(makeEvent(), after);

    expect((jsonLd.offers as { availability: string }).availability).toBe(
      "https://schema.org/SoldOut",
    );
  });

  it("carries the poster only when the DTO has one", () => {
    expect(buildEventJsonLd(makeEvent(), NOW).image).toBe(
      "https://images.example.test/neon.jpg",
    );
    expect(buildEventJsonLd(makeEvent({ imageUrl: null }), NOW)).not.toHaveProperty(
      "image",
    );
  });

  it("serialises with no undefined anywhere in the graph", () => {
    const jsonLd = buildEventJsonLd(makeEvent({ imageUrl: null }), NOW);

    expect(findUndefined(jsonLd)).toEqual([]);
    expect(JSON.stringify(jsonLd)).not.toContain("undefined");
  });
});

describe("eventRouteMeta — the descriptor a route hands to the hook", () => {
  it("points at the event page and marks it as an article with its own JSON-LD", () => {
    const meta = eventRouteMeta(makeEvent(), NOW);

    expect(meta.path).toBe("/events/evt_neon");
    expect(meta.type).toBe("article");
    expect(meta.title).toBe(eventPageTitle(makeEvent()));
    expect(meta.description).toBe(eventPageDescription(makeEvent()));
    expect(meta.jsonLd).toMatchObject({ "@type": "Event", name: "Neon Nights: Synthwave Live" });
    expect(meta.noindex).toBeUndefined();
  });
});
