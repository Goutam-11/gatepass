import { DomainError } from "../lib/errors.js";
import { isUuid } from "../lib/uuid.js";
import {
  DuplicateEventCodeError,
  type Actor,
  type EventPageResult,
  type EventQuery,
  type EventRecord,
  type EventService,
  type EventServiceDeps,
  type EventRepository,
  type PageRequest,
  type PageWindow,
} from "./types.js";
import { clampPage, pageWindow } from "../lib/pagination.js";
import {
  assertEventCreate,
  assertEventUpdate,
  assertSeatIncrease,
  parseEventQuery,
} from "./validation.js";

export function createEventService({ events, clock }: EventServiceDeps): EventService {
  return {
    async create(actor, input) {
      const draft = assertEventCreate(input, clock.now());

      return persistEvent(() => events.create({ ...draft, organizerId: actor.id }));
    },

    async update(actor, id, input) {
      const event = await requireMutableEvent(events, actor, id);
      const patch = assertEventUpdate(input, clock.now());

      const updated = await persistEvent(() => events.update(event.id, patch));
      if (updated === null) {
        throw noSuchEvent();
      }

      return updated;
    },

    async remove(actor, id) {
      const event = await requireMutableEvent(events, actor, id);

      if (await events.remove(event.id)) {
        return;
      }

      // The delete matched nothing: either a booking holds the event back or a
      // concurrent delete won the race. Only the first is an error.
      if ((await events.findById(event.id)) === null) {
        return;
      }

      throw new DomainError(
        "EVENT_HAS_BOOKINGS",
        "This event has bookings and cannot be deleted.",
        409,
      );
    },

    async list(query) {
      return browse(events, clock.now(), query);
    },

    async search(query) {
      return browse(events, clock.now(), query);
    },

    async mine(actor, query) {
      // The organizer console paginates but does not filter; past events stay visible.
      // An ADMIN can edit and delete any event (D11), so their console shows the
      // whole catalogue; an ORGANIZER (and a USER, who owns nothing) sees their own.
      const request = parseEventQuery(query).page;

      if (actor.role === "ADMIN") {
        // Admin rows are labelled with the owner's address — the widening lives
        // on this path only, so the public reads keep the plain `EventRecord`.
        return paginate(events, { filter: {} }, request, (scoped, window) =>
          events.pageWithOrganizer(scoped, window),
        );
      }

      return paginate(events, { filter: {}, organizerId: actor.id }, request);
    },

    async get(id) {
      assertEventId(id);

      // No clock, no ownership, no filter: reading one event is the public
      // catalogue's by-id lookup, so a past or sold-out row is still readable.
      const event = await events.findById(id);

      if (event === null) {
        throw noSuchEvent();
      }

      return event;
    },

    async addSeats(actor, id, input) {
      const event = await requireMutableEvent(events, actor, id);
      const seats = assertSeatIncrease(input);

      const updated = await events.addSeats(event.id, seats);
      if (updated === null) {
        throw noSuchEvent();
      }

      return updated;
    },
  };
}

/**
 * D11: the owner or a platform ADMIN, and nothing else. The event is loaded
 * first so "does not exist" (404) is distinguishable from "not yours" (403);
 * ownership is settled before the request body is read, so a stranger cannot
 * probe the schema with invalid payloads.
 */
async function requireMutableEvent(
  events: EventRepository,
  actor: Actor,
  id: string,
): Promise<EventRecord> {
  assertEventId(id);

  const event = await events.findById(id);

  if (event === null) {
    throw noSuchEvent();
  }

  if (actor.role !== "ADMIN" && event.organizerId !== actor.id) {
    throw new DomainError("FORBIDDEN", "You do not have access to this event.", 403);
  }

  return event;
}

/** The same 404 from every place an event can turn out to be gone. */
function noSuchEvent(): DomainError {
  return new DomainError("NOT_FOUND", "No such event.", 404);
}

/**
 * A path parameter that is not a uuid reaches Postgres as a `uuid` parameter
 * and the driver raises a cast error before findById can return null — a 500
 * for a request whose answer is plainly "no such event". Every event path
 * refuses the shape before the store, so the 404 stays the domain answer and
 * the repository is never asked about an id it could not have stored.
 */
function assertEventId(id: string): void {
  if (!isUuid(id)) {
    throw noSuchEvent();
  }
}

/**
 * A unique-index race is the only database failure the create path can explain
 * to the caller; everything else is a bug that belongs in the 500 handler.
 */
async function persistEvent<T extends EventRecord | null>(write: () => Promise<T>): Promise<T> {
  try {
    return await write();
  } catch (error) {
    if (error instanceof DuplicateEventCodeError) {
      throw new DomainError("EVENT_CODE_TAKEN", "That event code is already in use.", 409, {
        code: "is already taken",
      });
    }

    throw error;
  }
}

/** /events and /events/search are one behaviour with two URLs (D18). */
function browse(
  events: EventRepository,
  now: Date,
  query: unknown,
): Promise<EventPageResult> {
  const parsed = parseEventQuery(query);

  return paginate(events, { filter: parsed.filter, upcomingAfter: now }, parsed.page);
}

/**
 * Asks for the total and the requested page at the same time, then clamps.
 *
 * The obvious shape — count, clamp, fetch — spends two round trips in series on
 * a database that is a network hop away. Nothing about the clamp needs the count
 * *before* the read: an out-of-range page comes back empty, and only then is it
 * worth asking again for the last page. So the common request waits once, and
 * the rare one (a page past the end) pays a second read rather than every
 * request paying for the possibility.
 *
 * A page past the end is still a redirect to the last page rather than an empty
 * screen, and an empty catalogue still reports page 1, so the meta object is
 * always renderable.
 *
 * The reader is a parameter because the admin console's page carries one extra
 * joined field: the counting, clamping and overlap rules stay shared, and only
 * the row read differs.
 *
 * Two statements, so `total` can be a moment stale under a concurrent write.
 * That is inherent to offset pagination and harmless here: the worst case is a
 * page whose count is off by one until the next request.
 */
async function paginate(
  events: EventRepository,
  query: EventQuery,
  request: PageRequest,
  read: (query: EventQuery, window: PageWindow) => Promise<EventRecord[]> = (scoped, window) =>
    events.page(scoped, window),
): Promise<EventPageResult> {
  const [total, asked] = await Promise.all([events.count(query), read(query, pageWindow(request))]);
  const clamped = clampPage(request, total);

  // In range, or nothing to clamp to: the first read is the answer.
  if (clamped.page === request.page || total === 0) {
    return { data: asked, meta: { ...clamped, total } };
  }

  const data = await read(query, pageWindow(clamped));

  return { data, meta: { ...clamped, total } };
}

