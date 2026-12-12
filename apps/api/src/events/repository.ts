import type { Event as EventModel } from "../generated/prisma/client.js";
import type { PrismaHandle } from "../db/client.js";
import { isMissingRecord, isUniqueViolation } from "../lib/prismaErrors.js";
import { buildEventWhere } from "./filter.js";
import {
  DuplicateEventCodeError,
  type EventRecord,
  type EventRepository,
  type NewEventRecord,
} from "./types.js";

const ORDER_BY = [{ startsAt: "asc" as const }, { id: "asc" as const }];

export function createEventRepository(prisma: PrismaHandle): EventRepository {
  return {
    async create(input: NewEventRecord): Promise<EventRecord> {
      const row = await translateDuplicateCode(input.code, () =>
        prisma.event.create({ data: { ...input, seatsAvailable: input.seatsTotal } }),
      );

      return toRecord(row);
    },

    async findById(id: string): Promise<EventRecord | null> {
      const row = await prisma.event.findUnique({ where: { id } });
      return row === null ? null : toRecord(row);
    },

    async update(id: string, patch): Promise<EventRecord | null> {
      try {
        const row = await translateDuplicateCode(patch.code ?? id, () =>
          prisma.event.update({ where: { id }, data: patch }),
        );

        return toRecord(row);
      } catch (error) {
        // The ownership read said the row existed; the delete that followed
        // won the race. That is the caller's desired end state, not a 500.
        if (isMissingRecord(error)) {
          return null;
        }

        throw error;
      }
    },

    async remove(id: string): Promise<boolean> {
      // The booking check is part of the delete, not a read before it, so an
      // existing booking always stops it and a row that vanished is "nothing to
      // do" rather than a 500.
      //
      // Known limit, recorded in decisions/phase-6-bookings.md: the NOT EXISTS
      // is evaluated against this statement's snapshot, so a booking that
      // commits after that snapshot but before this row lock is taken would be
      // invisible and the ON DELETE CASCADE would remove it. The fix is to make
      // bookings_event_id_fkey RESTRICT and map 23503 to EVENT_HAS_BOOKINGS; it
      // needs a migration, so it is an open item rather than a claim.
      const { count } = await prisma.event.deleteMany({
        where: { id, bookings: { none: {} } },
      });

      return count > 0;
    },

    async addSeats(id: string, seats: number): Promise<EventRecord | null> {
      const row = await nullWhenMissing(() =>
        prisma.event.update({
          where: { id },
          data: {
            // Two increments in one UPDATE: the CHECK constraint sees a single
            // new row, so total and available can never disagree.
            seatsTotal: { increment: seats },
            seatsAvailable: { increment: seats },
          },
        }),
      );

      return row === null ? null : toRecord(row);
    },
    async count(query): Promise<number> {
      return prisma.event.count({ where: buildEventWhere(query) });
    },

    async page(query, { skip, take }): Promise<EventRecord[]> {
      const rows = await prisma.event.findMany({
        where: buildEventWhere(query),
        // A total order: id breaks startsAt ties so a row cannot appear on two
        // pages (or vanish between them) while the user paginates.
        orderBy: ORDER_BY,
        skip,
        take,
      });

      return rows.map(toRecord);
    },
  };
}

/**
 * The unique code index is the only write failure with a domain meaning; both
 * writes that can hit it translate through here so the two paths cannot drift.
 */
async function translateDuplicateCode<T>(code: string, write: () => Promise<T>): Promise<T> {
  try {
    return await write();
  } catch (error) {
    if (isUniqueViolation(error)) {
      throw new DuplicateEventCodeError(code);
    }

    throw error;
  }
}


/**
 * A row that vanished between the ownership read and the write is the caller's
 * desired end state, not a 500 — both writes that can meet that race say so
 * through here.
 */
async function nullWhenMissing<T>(write: () => Promise<T>): Promise<T | null> {
  try {
    return await write();
  } catch (error) {
    if (isMissingRecord(error)) {
      return null;
    }

    throw error;
  }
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
