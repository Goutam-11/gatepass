import type { Event as EventModel } from "../generated/prisma/client.js";
import type { PrismaHandle } from "../db/client.js";
import { isMissingRecord, isRefusedDelete, isUniqueViolation } from "../lib/prismaErrors.js";
import { buildEventWhere } from "./filter.js";
import {
  DuplicateEventCodeError,
  type AdminEventRecord,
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
      // No booking pre-check: `bookings_event_id_fkey` is RESTRICT, so the
      // database refuses the delete whenever any booking — committed or racing
      // this very statement — references the row. The constraint sees state a
      // statement snapshot cannot, which is what closes the delete-vs-book race.
      try {
        const { count } = await prisma.event.deleteMany({ where: { id } });
        return count > 0;
      } catch (error) {
        if (isRefusedDelete(error)) {
          return false;
        }

        throw error;
      }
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

    async pageWithOrganizer(query, { skip, take }): Promise<AdminEventRecord[]> {
      const rows = await prisma.event.findMany({
        where: buildEventWhere(query),
        orderBy: ORDER_BY,
        skip,
        take,
        // The admin console's label, joined once. The page is still one round
        // trip and the ordering/pagination above are unchanged; a per-row lookup
        // would be the N+1 this avoids.
        include: { organizer: { select: { email: true } } },
      });

      return rows.map((row) => ({ ...toRecord(row), organizerEmail: row.organizer.email }));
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
  city,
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
    city,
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
