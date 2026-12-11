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

    async findById(id: string): Promise<EventRecord | null> {
      const row = await prisma.event.findUnique({ where: { id } });
      return row === null ? null : toRecord(row);
    },

    async update(id: string, patch): Promise<EventRecord> {
      try {
        return toRecord(await prisma.event.update({ where: { id }, data: patch }));
      } catch (error) {
        if (isUniqueViolation(error)) {
          throw new DuplicateEventCodeError(patch.code ?? id);
        }

        throw error;
      }
    },

    async remove(id: string): Promise<void> {
      // deleteMany instead of delete: a row that vanished between the ownership
      // read and this write is already the caller's desired end state, not a 500.
      await prisma.event.deleteMany({ where: { id } });
    },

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
