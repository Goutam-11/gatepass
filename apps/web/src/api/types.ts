/**
 * The wire contract, copied from the API's DTOs (apps/api/src/{events,auth,bookings}).
 *
 * `packages/shared` does not exist yet; Phase 7 keeps these local so the SPA can
 * be built without a second build step. Extracting them is a Phase 8/9 job and is
 * recorded in decisions/phase-7-spa-core.md.
 */

export type Role = "USER" | "ORGANIZER" | "ADMIN";

export const CATEGORIES = ["concert", "conference", "sports", "theatre", "other"] as const;
export type Category = (typeof CATEGORIES)[number];

export const CATEGORY_LABELS: Record<Category, string> = {
  concert: "Concert",
  conference: "Conference",
  sports: "Sports",
  theatre: "Theatre",
  other: "Other",
};

export type EventDto = {
  id: string;
  code: string;
  name: string;
  venue: string;
  /** The city the venue sits in; the API backfills it from the venue's last comma segment. */
  city: string;
  category: Category;
  /** ISO-8601 UTC on the wire (D15). */
  startsAt: string;
  pricePaise: number;
  currency: string;
  imageUrl: string | null;
  seatsTotal: number;
  seatsAvailable: number;
  organizerId: string;
  /**
   * Only an ADMIN's `/api/events/mine` carries the owner's email; organizers
   * read their own list and the public catalogue never has it.
   */
  organizerEmail?: string | null;
  createdAt: string;
  updatedAt: string;
};

export type PageMeta = { page: number; pageSize: number; total: number };
export type Page<T> = { data: T[]; meta: PageMeta };

export type PublicUser = { id: string; email: string; role: Role };
export type AuthResponse = { token: string; user: PublicUser };

export type BookingStatus = "confirmed" | "cancelled";

export type BookingDto = {
  id: string;
  eventId: string;
  eventCode: string;
  userId: string;
  tickets: number;
  totalPaise: number;
  status: BookingStatus;
  bookedAt: string;
  cancelledAt: string | null;
};

export type BookingEvent = {
  code: string;
  name: string;
  venue: string;
  /** The calendar's chip colour and legend read this; the API selects it. */
  category: Category;
  startsAt: string;
  imageUrl: string | null;
};

export type BookingWithEvent = BookingDto & { event: BookingEvent };

export type EventFilters = {
  q?: string;
  venue?: string;
  /** Case-insensitive city match; omitted means every city. */
  city?: string;
  category?: Category;
  /** ISO-8601 date or date-time; the API parses both. */
  from?: string;
  to?: string;
  minPrice?: number;
  maxPrice?: number;
  page?: number;
  pageSize?: number;
};

/**
 * PUT is PATCH-shaped (PLAN §5.4): only the keys present are validated and
 * written. `seatsTotal` is absent at the type level, because inventory grows
 * through add-seats only.
 */
export type EventUpdateInput = Partial<{
  code: string;
  name: string;
  venue: string;
  category: Category;
  startsAt: string;
  pricePaise: number;
  imageUrl: string | null;
}>;

export type EventCreateInput = {
  code: string;
  name: string;
  venue: string;
  category: Category;
  startsAt: string;
  pricePaise: number;
  imageUrl: string | null;
  seatsTotal: number;
};

export type ApiErrorBody = {
  error: { code: string; message: string; fields?: Record<string, string> };
};
