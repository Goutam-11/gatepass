import { DomainError } from "../lib/errors.js";
import {
  DuplicateEventCodeError,
  type Actor,
  type EventRecord,
  type EventService,
  type EventServiceDeps,
  type EventRepository,
} from "./types.js";
import { assertEventCreate, assertEventUpdate } from "./validation.js";

export function createEventService({ events, clock }: EventServiceDeps): EventService {
  return {
    async create(actor, input) {
      const draft = assertEventCreate(input, clock.now());

      return persistEvent(() => events.create({ ...draft, organizerId: actor.id }));
    },

    async update(actor, id, input) {
      const event = await requireMutableEvent(events, actor, id);
      const patch = assertEventUpdate(input, clock.now());

      return persistEvent(() => events.update(event.id, patch));
    },

    async remove(actor, id) {
      const event = await requireMutableEvent(events, actor, id);
      await events.remove(event.id);
    },

    list: notImplemented,
    search: notImplemented,
    mine: notImplemented,
    addSeats: notImplemented,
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
  const event = await events.findById(id);

  if (event === null) {
    throw new DomainError("NOT_FOUND", "No such event.", 404);
  }

  if (actor.role !== "ADMIN" && event.organizerId !== actor.id) {
    throw new DomainError("FORBIDDEN", "You do not have access to this event.", 403);
  }

  return event;
}

/**
 * A unique-index race is the only database failure the create path can explain
 * to the caller; everything else is a bug that belongs in the 500 handler.
 */
async function persistEvent(write: () => Promise<EventRecord>): Promise<EventRecord> {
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

/** Each behaviour lands in its own red → green → refactor cycle. */
function notImplemented(): never {
  throw new Error("not implemented");
}
