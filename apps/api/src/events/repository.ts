import type { Event as EventModel } from "../generated/prisma/client.js";
import type { PrismaHandle } from "../db/client.js";
import { isUniqueViolation } from "../lib/prismaErrors.js";
import {
  DuplicateEventCodeError,
  type EventRecord,
  type EventRepository,
  type NewEventRecord,
} from "./types.js";

export function createEventRepository(prisma: PrismaHandle): EventRepository {
  return {
    async create(input: NewEventRecord): Promise<EventRecord> {
      try {
        return toRecord(
          await prisma.event.create({
            data: { ...input, seatsAvailable: input.seatsTotal },
          }),
        );
      } catch (error) {
        if (isUniqueViolation(error)) {
          throw new DuplicateEventCodeError(input.code);
        }

        throw error;
      }
    },

    findById: notImplemented,
    update: notImplemented,
    remove: notImplemented,
    addSeats: notImplemented,
    count: notImplemented,
    page: notImplemented,
  };
}

function notImplemented(): never {
  throw new Error("not implemented");
}

function toRecord({
  id,
  code,
  name,
  venue,
  category,
  startsAt,
  pricePaise,
  currency,
  imageUrl,
  seatsTotal,
  seatsAvailable,
  organizerId,
  createdAt,
  updatedAt,
}: EventModel): EventRecord {
  return {
    id,
    code,
    name,
    venue,
    category,
    startsAt,
    pricePaise,
    currency,
    imageUrl,
    seatsTotal,
    seatsAvailable,
    organizerId,
    createdAt,
    updatedAt,
  };
}
