import { DomainError } from "../lib/errors.js";
import {
  DuplicateEventCodeError,
  type EventRecord,
  type EventService,
  type EventServiceDeps,
} from "./types.js";
import { assertEventCreate } from "./validation.js";

export function createEventService({ events, clock }: EventServiceDeps): EventService {
  return {
    async create(actor, input) {
      const draft = assertEventCreate(input, clock.now());

      return persistEvent(() => events.create({ ...draft, organizerId: actor.id }));
    },

    list: notImplemented,
    search: notImplemented,
    mine: notImplemented,
    update: notImplemented,
    remove: notImplemented,
    addSeats: notImplemented,
  };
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
