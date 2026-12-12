import type { Category } from "../generated/prisma/enums.js";
import type { Actor } from "../lib/actor.js";
import type { Clock } from "../lib/clock.js";

/** A row as the API returns it: dates stay `Date` until the JSON boundary. */
export type EventRecord = {
  id: string;
  code: string;
  name: string;
  venue: string;
  /** D33: the column the public list filters on; always present on the wire. */
  city: string;
  category: Category;
  startsAt: Date;
  pricePaise: number;
  currency: string;
  imageUrl: string | null;
  seatsTotal: number;
  seatsAvailable: number;
  organizerId: string;
  createdAt: Date;
  updatedAt: Date;
};

/**
 * The admin console's row: the event every other read returns, plus the owner's
 * address. The widening is a separate type on purpose — `EventRecord` never
 * gains the field, so the public reads cannot leak it by accident.
 */
export type AdminEventRecord = EventRecord & { organizerEmail: string };

/** Validated create input: the only fields an organizer supplies. */
export type EventDraft = {
  code: string;
  name: string;
  venue: string;
  /** Supplied by the organizer or derived from the venue, never demanded. */
  city: string;
  category: Category;
  startsAt: Date;
  pricePaise: number;
  imageUrl: string | null;
  seatsTotal: number;
};

/** What the repository needs to insert: the draft plus the actor it belongs to. */
export type NewEventRecord = EventDraft & { organizerId: string };

/**
 * A partial update. `seatsTotal` is omitted at the type level as well as
 * refused at the boundary: inventory grows through add-seats, and a future
 * caller cannot move the counters by accident.
 */
export type EventPatch = Partial<Omit<EventDraft, "seatsTotal">>;

/** The public search vocabulary, already parsed into typed values. */
export type EventFilter = {
  q?: string;
  venue?: string;
  /** D33: case-insensitive exact match on the event's city. */
  city?: string;
  category?: Category;
  from?: Date;
  to?: Date;
  minPrice?: number;
  maxPrice?: number;
};

import type { PageRequest, PageWindow } from "../lib/pagination.js";
export type { PageRequest, PageWindow };

/** What the repository is asked to match; `upcomingAfter` is the clock's now(). */
export type EventQuery = {
  filter: EventFilter;
  upcomingAfter?: Date;
  organizerId?: string;
};

export type EventMeta = { page: number; pageSize: number; total: number };

export type EventPageResult = { data: EventRecord[]; meta: EventMeta };

export type { Actor };

/**
 * A lost race for the unique event-code index. Signalled by the repository, so
 * the service can map it to a 409 without knowing which driver raised it.
 */
export class DuplicateEventCodeError extends Error {
  constructor(code: string) {
    super(`An event already exists with code ${code}.`);
    this.name = "DuplicateEventCodeError";
  }
}

export type EventRepository = {
  create(input: NewEventRecord): Promise<EventRecord>;
  findById(id: string): Promise<EventRecord | null>;
  /** Null when the row is gone by the time the write lands; the caller turns that into a 404. */
  update(id: string, patch: EventPatch): Promise<EventRecord | null>;
  /** False when the row still exists because a booking references it. */
  remove(id: string): Promise<boolean>;
  /** Null when the event disappeared; the caller turns that into a 404. */
  addSeats(id: string, seats: number): Promise<EventRecord | null>;
  count(query: EventQuery): Promise<number>;
  page(query: EventQuery, window: PageWindow): Promise<EventRecord[]>;
  /**
   * The same page with the owner's address joined in, for the admin console.
   * One query, not a lookup per row; the ordering and pagination are the page's.
   */
  pageWithOrganizer(query: EventQuery, window: PageWindow): Promise<AdminEventRecord[]>;
};

export type EventServiceDeps = { events: EventRepository; clock: Clock };

export type EventService = {
  create(actor: Actor, input: unknown): Promise<EventRecord>;
  list(query: unknown): Promise<EventPageResult>;
  search(query: unknown): Promise<EventPageResult>;
  mine(actor: Actor, query: unknown): Promise<EventPageResult>;
  /** One event by id, past or sold-out included; a read is not the upcoming list. */
  get(id: string): Promise<EventRecord>;
  update(actor: Actor, id: string, input: unknown): Promise<EventRecord>;
  remove(actor: Actor, id: string): Promise<void>;
  addSeats(actor: Actor, id: string, input: unknown): Promise<EventRecord>;
};
