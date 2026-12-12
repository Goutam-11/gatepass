import type { EventDto, Page, PageMeta } from "../../api/types";

/** One factory for the DTO every dashboard spec reads, with the spec's defaults. */
export function makeEvent(overrides: Partial<EventDto> = {}): EventDto {
  return {
    id: "evt_neon",
    code: "GP-NEON-NIGHTS",
    name: "Neon Nights: Synthwave Live",
    venue: "Jawahar Kala Kendra, Jaipur",
    city: "Jaipur",
    category: "concert",
    startsAt: "2027-02-14T13:30:00.000Z",
    pricePaise: 149900,
    currency: "INR",
    imageUrl: null,
    seatsTotal: 240,
    seatsAvailable: 37,
    organizerId: "org_1",
    createdAt: "2026-12-01T00:00:00.000Z",
    updatedAt: "2026-12-01T00:00:00.000Z",
    ...overrides,
  };
}

export function makePage(data: EventDto[], meta: Partial<PageMeta> = {}): Page<EventDto> {
  return {
    data,
    meta: { page: 1, pageSize: 12, total: data.length, ...meta },
  };
}
