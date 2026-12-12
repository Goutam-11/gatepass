import { describe, expect, it } from "vitest";
import type { PrismaHandle } from "../../src/db/client.js";
import { createEventRepository } from "../../src/events/repository.js";
import { DuplicateEventCodeError } from "../../src/events/types.js";

/**
 * The adapter's whole job on the create path is to keep the database's unique
 * index from becoming a 500. The Neon HTTP driver adapter raises the Postgres
 * SQLSTATE `23505`, not Prisma's documented `P2002`; both are accepted because
 * Prisma itself may raise the latter for a client-side check.
 */
function prismaFailingWith(error: unknown): PrismaHandle {
  return {
    event: {
      create: () => Promise.reject(error),
    },
  } as unknown as PrismaHandle;
}

function prismaCapturing(): { prisma: PrismaHandle; calls: { data: Record<string, unknown> }[] } {
  const calls: { data: Record<string, unknown> }[] = [];

  const prisma = {
    event: {
      create: (args: { data: Record<string, unknown> }) => {
        calls.push(args);
        return Promise.resolve({
          id: "event-1",
          currency: "INR",
          seatsAvailable: 240,
          createdAt: new Date("2026-12-11T12:00:00.000Z"),
          updatedAt: new Date("2026-12-11T12:00:00.000Z"),
          ...args.data,
        });
      },
    },
  } as unknown as PrismaHandle;

  return { prisma, calls };
}

const uniqueViolation = (code: string) =>
  Object.assign(new Error("duplicate key value violates unique constraint"), {
    code,
    meta: { target: ["code"] },
  });

/** One row exactly as the generated model returns it, city included. */
const STORED_ROW = {
  id: "8f14e45f-ceea-467f-a1b2-3a1f0f0c9d21",
  code: "GP-NEON-NIGHTS",
  name: "Neon Nights: Synthwave Live",
  venue: "Jawahar Kala Kendra, Jaipur",
  city: "Jaipur",
  category: "concert",
  startsAt: new Date("2027-02-14T13:30:00.000Z"),
  pricePaise: 149900,
  currency: "INR",
  imageUrl: null,
  seatsTotal: 240,
  seatsAvailable: 37,
  organizerId: "organizer-a",
  createdAt: new Date("2026-12-11T12:00:00.000Z"),
  updatedAt: new Date("2026-12-11T12:00:00.000Z"),
};

describe("createEventRepository().findById", () => {
  it("maps the stored city onto the record the API returns", async () => {
    const prisma = {
      event: {
        findUnique: () => Promise.resolve(STORED_ROW),
      },
    } as unknown as PrismaHandle;

    const record = await createEventRepository(prisma).findById(STORED_ROW.id);

    // The adapter destructures the row field by field: a column it does not name
    // is silently dropped, so the DTO would lose the city the migration added.
    expect(record).toMatchObject({ id: STORED_ROW.id, city: "Jaipur" });
  });
});

const NEW_EVENT = {
  code: "GP-NEON-NIGHTS",
  name: "Neon Nights: Synthwave Live",
  venue: "Jawahar Kala Kendra, Jaipur",
  // The draft carries the city the create path derived from that venue.
  city: "Jaipur",
  category: "concert" as const,
  startsAt: new Date("2027-02-14T13:30:00.000Z"),
  pricePaise: 149900,
  imageUrl: null,
  seatsTotal: 240,
  organizerId: "organizer-a",
};

describe("createEventRepository().create", () => {
  it("translates a Postgres unique violation (SQLSTATE 23505)", async () => {
    const repository = createEventRepository(prismaFailingWith(uniqueViolation("23505")));

    await expect(repository.create(NEW_EVENT)).rejects.toBeInstanceOf(DuplicateEventCodeError);
  });

  it("translates Prisma's documented P2002 as well", async () => {
    const repository = createEventRepository(prismaFailingWith(uniqueViolation("P2002")));

    await expect(repository.create(NEW_EVENT)).rejects.toBeInstanceOf(DuplicateEventCodeError);
  });

  it("rethrows an unrelated database failure untouched", async () => {
    const repository = createEventRepository(prismaFailingWith(uniqueViolation("P1001")));

    await expect(repository.create(NEW_EVENT)).rejects.not.toBeInstanceOf(DuplicateEventCodeError);
  });

  it("inserts the seat counters together", async () => {
    const { prisma, calls } = prismaCapturing();

    await createEventRepository(prisma).create(NEW_EVENT);

    expect(calls).toHaveLength(1);
    expect(calls[0]?.data).toMatchObject({
      code: "GP-NEON-NIGHTS",
      seatsTotal: 240,
      seatsAvailable: 240,
      organizerId: "organizer-a",
    });
  });
});

function prismaUpdating(seats: number): {
  prisma: PrismaHandle;
  calls: { where: { id: string }; data: Record<string, unknown> }[];
} {
  const calls: { where: { id: string }; data: Record<string, unknown> }[] = [];

  const prisma = {
    event: {
      update: (args: { where: { id: string }; data: Record<string, unknown> }) => {
        calls.push(args);
        return Promise.resolve({
          id: args.where.id,
          code: "GP-NEON-NIGHTS",
          name: "Neon Nights: Synthwave Live",
          venue: "Jawahar Kala Kendra, Jaipur",
          category: "concert",
          startsAt: new Date("2027-02-14T13:30:00.000Z"),
          pricePaise: 149900,
          currency: "INR",
          imageUrl: null,
          seatsTotal: 100 + seats,
          seatsAvailable: 100 + seats,
          organizerId: "organizer-a",
          createdAt: new Date("2026-12-11T12:00:00.000Z"),
          updatedAt: new Date("2026-12-11T12:00:01.000Z"),
        });
      },
    },
    // add-seats must be a single statement, so an interactive transaction is a
    // failure of this adapter, not an implementation detail.
    $transaction: () => {
      throw new Error("the HTTP adapter cannot open an interactive transaction");
    },
  } as unknown as PrismaHandle;

  return { prisma, calls };
}

describe("createEventRepository().addSeats", () => {
  it("increments both counters in one statement, with no transaction", async () => {
    const seats = 40;
    const { prisma, calls } = prismaUpdating(seats);

    const updated = await createEventRepository(prisma).addSeats("event-1", seats);

    expect(calls).toHaveLength(1);
    expect(calls[0]).toEqual({
      where: { id: "event-1" },
      data: { seatsTotal: { increment: 40 }, seatsAvailable: { increment: 40 } },
    });
    expect(updated).toMatchObject({ seatsTotal: 140, seatsAvailable: 140 });
  });

  it("answers null when the row is gone, so the caller can render a 404", async () => {
    const prisma = {
      event: {
        update: () => Promise.reject(Object.assign(new Error("Record not found"), { code: "P2025" })),
      },
    } as unknown as PrismaHandle;

    await expect(createEventRepository(prisma).addSeats("event-1", 5)).resolves.toBeNull();
  });
});

describe("createEventRepository().update", () => {
  it("answers null when the row was deleted before the write", async () => {
    const prisma = {
      event: {
        update: () => Promise.reject(Object.assign(new Error("Record not found"), { code: "P2025" })),
      },
    } as unknown as PrismaHandle;

    await expect(
      createEventRepository(prisma).update("event-1", { name: "Gone" }),
    ).resolves.toBeNull();
  });
});

describe("createEventRepository().page", () => {
  it("breaks ties on startsAt with the id, so pages cannot overlap", async () => {
    const calls: { orderBy?: unknown }[] = [];
    const prisma = {
      event: {
        findMany: (args: { orderBy?: unknown }) => {
          calls.push(args);
          return Promise.resolve([]);
        },
      },
    } as unknown as PrismaHandle;

    await createEventRepository(prisma).page({ filter: {} }, { skip: 0, take: 12 });

    expect(calls[0]?.orderBy).toEqual([{ startsAt: "asc" }, { id: "asc" }]);
  });
});

describe("createEventRepository().pageWithOrganizer", () => {
  it("joins the owner's address into the page instead of looking it up per row", async () => {
    const calls: { include?: unknown; skip?: unknown; take?: unknown }[] = [];
    const prisma = {
      event: {
        findMany: (args: { include?: unknown; skip?: unknown; take?: unknown }) => {
          calls.push(args);
          return Promise.resolve([
            { ...STORED_ROW, organizer: { email: "a@gatepass.test" } },
          ]);
        },
      },
    } as unknown as PrismaHandle;

    const rows = await createEventRepository(prisma).pageWithOrganizer(
      { filter: {} },
      { skip: 0, take: 12 },
    );

    // The row keeps every field the normal read has, plus the human label.
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      code: "GP-NEON-NIGHTS",
      organizerId: "organizer-a",
      organizerEmail: "a@gatepass.test",
    });
    // One query: the include is part of the page read, not a lookup per row,
    // and the SQL pagination is untouched.
    expect(calls).toHaveLength(1);
    expect(calls[0]).toMatchObject({
      include: { organizer: { select: { email: true } } },
      skip: 0,
      take: 12,
    });
  });
});

describe("createEventRepository().remove", () => {
  function prismaDeleting(count: number): {
    prisma: PrismaHandle;
    calls: { where: unknown }[];
  } {
    const calls: { where: unknown }[] = [];

    const prisma = {
      event: {
        deleteMany: (args: { where: unknown }) => {
          calls.push(args);
          return Promise.resolve({ count });
        },
      },
    } as unknown as PrismaHandle;

    return { prisma, calls };
  }

  it("deletes by id and reports success", async () => {
    const { prisma, calls } = prismaDeleting(1);

    const removed = await createEventRepository(prisma).remove("event-1");

    expect(removed).toBe(true);
    // The relationship filter is gone on purpose: the foreign key decides now,
    // and it sees every committed booking rather than this statement's snapshot.
    expect(calls[0]?.where).toEqual({ id: "event-1" });
  });

  it("reports false when the row was already gone", async () => {
    const { prisma } = prismaDeleting(0);

    await expect(createEventRepository(prisma).remove("event-1")).resolves.toBe(false);
  });

  it.each([["23001"], ["23503"], ["P2003"], ["P2014"]])(
    "reports false when the database refuses the delete (%s)",
    async (code) => {
      const prisma = {
        event: {
          deleteMany: () => Promise.reject(Object.assign(new Error("FK violation"), { code })),
        },
      } as unknown as PrismaHandle;

      await expect(createEventRepository(prisma).remove("event-1")).resolves.toBe(false);
    },
  );

  it("rethrows an unrelated database failure", async () => {
    const prisma = {
      event: {
        deleteMany: () => Promise.reject(Object.assign(new Error("connection reset"), { code: "P1001" })),
      },
    } as unknown as PrismaHandle;

    await expect(createEventRepository(prisma).remove("event-1")).rejects.toThrow("connection reset");
  });
});
