import type { Event as EventModel } from "../generated/prisma/client.js";
import type { PrismaHandle } from "../db/client.js";
import {
  DuplicateEventCodeError,
  type EventRecord,
  type EventRepository,
  type NewEventRecord,
} from "./types.js";

/**
 * Both unique codes are accepted: through the Neon HTTP driver adapter the
 * Postgres SQLSTATE `23505` is what actually arrives, while `P2002` is what
 * Prisma documents and may raise itself. See auth/repository.ts for the
 * production incident that made this structural match necessary.
 */
const UNIQUE_VIOLATION_CODES = new Set(["23505", "P2002"]);

const isUniqueViolation = (error: unknown): boolean =>
  typeof error === "object" &&
  error !== null &&
  UNIQUE_VIOLATION_CODES.has(String((error as { code?: unknown }).code));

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
