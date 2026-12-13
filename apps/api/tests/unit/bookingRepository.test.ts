import { describe, expect, it } from "vitest";
import { bookSeats, cancelBooking, findBookingByKey } from "../../src/bookings/booking.sql.js";
import { createBookingRepository } from "../../src/bookings/repository.js";
import type { PrismaHandle } from "../../src/db/client.js";

const EVENT_ID = "8f14e45f-ceea-467f-a1b2-3a1f0f0c9d21";
const USER_ID = "0d5c1b7a-9f2e-4b1a-8a55-6f3d9c2e7b10";
const NOW = new Date("2026-12-12T09:00:00.000Z");

type RawRow = Record<string, unknown>;

function prismaReturning(rows: RawRow[]): {
  prisma: PrismaHandle;
  calls: { sql: string; params: unknown[] }[];
} {
  const calls: { sql: string; params: unknown[] }[] = [];

  const prisma = {
    $queryRaw: (strings: TemplateStringsArray, ...params: unknown[]) => {
      calls.push({ sql: strings.join("$?"), params });
      return Promise.resolve(rows);
    },
    // The HTTP adapter cannot open an interactive transaction: reaching for one
    // would be a design failure, so it throws here.
    $transaction: () => {
      throw new Error("the HTTP adapter cannot open an interactive transaction");
    },
  } as unknown as PrismaHandle;

  return { prisma, calls };
}

const bookedRow: RawRow = {
  id: "b3c9d0a1-77e2-4f18-9c33-2a5f8e1d4b66",
  event_id: EVENT_ID,
  code: "GP-NEON-NIGHTS",
  user_id: USER_ID,
  tickets: 2,
  total_paise: 299800,
  status: "confirmed",
  booked_at: "2026-12-12 09:00:00.123+00",
  cancelled_at: null,
};

describe("bookSeats", () => {
  it("decrements and inserts in a single statement, with no transaction", async () => {
    const { prisma, calls } = prismaReturning([bookedRow]);

    await bookSeats(prisma, {
      eventId: EVENT_ID,
      userId: USER_ID,
      tickets: 2,
      now: NOW,
      idempotencyKey: null,
    });

    expect(calls).toHaveLength(1);
  });

  it("guards the decrement with the bookable event and the available seats", async () => {
    const { prisma, calls } = prismaReturning([bookedRow]);

    await bookSeats(prisma, {
      eventId: EVENT_ID,
      userId: USER_ID,
      tickets: 2,
      now: NOW,
      idempotencyKey: null,
    });

    const sql = calls[0]?.sql ?? "";
    expect(sql).toMatch(/UPDATE\s+events/i);
    expect(sql).toMatch(/seats_available\s*=\s*seats_available\s*-/i);
    expect(sql).toMatch(/seats_available\s*>=\s*\$\?/i);
    expect(sql).toMatch(/starts_at\s*>\s*\$\?/i);
    expect(sql).toMatch(/INSERT\s+INTO\s+bookings/i);
    expect(sql).toMatch(/price_paise\s*\*\s*\$\?/i);
    // A parameterised statement binds each value where it is used; the count is
    // an implementation detail, but the values it binds are the contract.
    const params = calls[0]?.params ?? [];
    expect(params).toContain(EVENT_ID);
    expect(params).toContain(USER_ID);
    expect(params).toContain(2);
    expect(params.some((value) => value instanceof Date && value.getTime() === NOW.getTime())).toBe(
      true,
    );
  });

  it("carries the idempotency key in the same insert, so the index can refuse a replay", async () => {
    const { prisma, calls } = prismaReturning([bookedRow]);

    await bookSeats(prisma, {
      eventId: EVENT_ID,
      userId: USER_ID,
      tickets: 2,
      now: NOW,
      idempotencyKey: "idem-key-0001abcd",
    });

    expect(calls).toHaveLength(1);
    expect(calls[0]?.sql).toMatch(/INSERT\s+INTO\s+bookings\s*\([^)]*idempotency_key/i);
    expect(calls[0]?.params).toContain("idem-key-0001abcd");
  });

  it("binds null when the caller sent no key, so nulls never collide", async () => {
    const { prisma, calls } = prismaReturning([bookedRow]);

    await bookSeats(prisma, {
      eventId: EVENT_ID,
      userId: USER_ID,
      tickets: 2,
      now: NOW,
      idempotencyKey: null,
    });

    expect(calls[0]?.params).toContain(null);
  });

  it("maps the database row into the API booking", async () => {
    const { prisma } = prismaReturning([bookedRow]);

    const booking = await bookSeats(prisma, {
      eventId: EVENT_ID,
      userId: USER_ID,
      tickets: 2,
      now: NOW,
      idempotencyKey: null,
    });

    expect(booking).toEqual({
      id: "b3c9d0a1-77e2-4f18-9c33-2a5f8e1d4b66",
      eventId: EVENT_ID,
      eventCode: "GP-NEON-NIGHTS",
      userId: USER_ID,
      tickets: 2,
      totalPaise: 299800,
      status: "confirmed",
      bookedAt: new Date("2026-12-12T09:00:00.123Z"),
      cancelledAt: null,
    });
  });

  it("answers null when the statement matched no bookable row", async () => {
    const { prisma } = prismaReturning([]);

    await expect(
      bookSeats(prisma, {
        eventId: EVENT_ID,
        userId: USER_ID,
        tickets: 2,
        now: NOW,
        idempotencyKey: null,
      }),
    ).resolves.toBeNull();
  });
});

describe("cancelBooking", () => {
  const cancelledRow: RawRow = {
    ...bookedRow,
    status: "cancelled",
    cancelled_at: "2026-12-12 09:05:00.500+00",
  };

  it("cancels and restores the seats in a single statement, with no transaction", async () => {
    const { prisma, calls } = prismaReturning([cancelledRow]);

    await cancelBooking(prisma, "b3c9d0a1-77e2-4f18-9c33-2a5f8e1d4b66", USER_ID, NOW);

    expect(calls).toHaveLength(1);
  });

  it("puts the owner, the status and the start time inside that statement", async () => {
    const { prisma, calls } = prismaReturning([cancelledRow]);

    await cancelBooking(prisma, "b3c9d0a1-77e2-4f18-9c33-2a5f8e1d4b66", USER_ID, NOW);

    const sql = calls[0]?.sql ?? "";
    expect(sql).toMatch(/status\s*=\s*'confirmed'/i);
    expect(sql).toMatch(/cancelled_at\s*=\s*\$\?/i);
    expect(sql).toMatch(/user_id\s*=\s*\$\?/i);
    expect(sql).toMatch(/starts_at\s*>\s*\$\?/i);
    // The restore rides in the same statement, or a crash between the two would
    // leave the seats gone forever.
    expect(sql).toMatch(/seats_available\s*=\s*[\w.]*seats_available\s*\+\s*[\w.]*tickets/i);
    expect(calls[0]?.params).toContain(USER_ID);
    expect(
      (calls[0]?.params ?? []).some((value) => value instanceof Date && value.getTime() === NOW.getTime()),
    ).toBe(true);
  });

  it("reports the cancelled booking with its cancellation time", async () => {
    const { prisma } = prismaReturning([cancelledRow]);

    const booking = await cancelBooking(prisma, "b3c9d0a1-77e2-4f18-9c33-2a5f8e1d4b66", USER_ID, NOW);

    expect(booking).toMatchObject({ status: "cancelled" });
    expect(booking?.cancelledAt).toEqual(new Date("2026-12-12T09:05:00.500Z"));
  });

  it("answers null when nothing matched — already cancelled, started, or not yours", async () => {
    const { prisma } = prismaReturning([]);

    await expect(
      cancelBooking(prisma, "b3c9d0a1-77e2-4f18-9c33-2a5f8e1d4b66", USER_ID, NOW),
    ).resolves.toBeNull();
  });
});

describe("findBookingByKey", () => {
  it("reads the booking the caller already made under this key", async () => {
    const { prisma, calls } = prismaReturning([bookedRow]);

    const booking = await findBookingByKey(prisma, USER_ID, "idem-key-0001abcd");

    expect(booking).toMatchObject({ id: bookedRow.id, status: "confirmed" });
    expect(calls).toHaveLength(1);
    const sql = calls[0]?.sql ?? "";
    expect(sql).toMatch(/FROM\s+bookings/i);
    expect(sql).toMatch(/user_id\s*=\s*\$\?/i);
    expect(sql).toMatch(/idempotency_key\s*=\s*\$\?/i);
    expect(sql).toMatch(/LIMIT\s+1/i);
    // The key is scoped to the caller, never looked up globally.
    expect(calls[0]?.params).toEqual(expect.arrayContaining([USER_ID, "idem-key-0001abcd"]));
  });

  it("answers null when the key has never been seen", async () => {
    const { prisma } = prismaReturning([]);

    await expect(findBookingByKey(prisma, USER_ID, "idem-key-0001abcd")).resolves.toBeNull();
  });
});

describe("countByUser and pageByUser", () => {
  const joinedRow = {
    id: "b3c9d0a1-77e2-4f18-9c33-2a5f8e1d4b66",
    eventId: EVENT_ID,
    userId: USER_ID,
    tickets: 2,
    totalPaise: 299800,
    status: "confirmed" as const,
    bookedAt: new Date("2026-12-12T09:00:00.123Z"),
    cancelledAt: null,
    event: {
      code: "GP-NEON-NIGHTS",
      name: "Neon Nights: Synthwave Live",
      venue: "Jawahar Kala Kendra, Jaipur",
      city: "Jaipur",
      category: "concert",
      startsAt: new Date("2027-02-14T13:30:00.000Z"),
      imageUrl: null,
    },
  };

  function prismaWithBookings(rows: unknown[]): {
    prisma: PrismaHandle;
    args: { count?: unknown; findMany?: unknown }[];
  } {
    const args: { count?: unknown; findMany?: unknown }[] = [];

    const prisma = {
      booking: {
        count: (input: unknown) => {
          args.push({ count: input });
          return Promise.resolve(rows.length);
        },
        findMany: (input: unknown) => {
          args.push({ findMany: input });
          return Promise.resolve(rows);
        },
      },
    } as unknown as PrismaHandle;

    return { prisma, args };
  }

  it("counts and pages only the caller's bookings, newest first", async () => {
    const { prisma, args } = prismaWithBookings([joinedRow]);
    const repository = createBookingRepository(prisma);

    await repository.countByUser(USER_ID);
    await repository.pageByUser(USER_ID, { skip: 12, take: 12 });

    expect(args[0]?.count).toEqual({ where: { userId: USER_ID } });
    expect(args[1]?.findMany).toMatchObject({
      where: { userId: USER_ID },
      orderBy: [{ bookedAt: "desc" }, { id: "asc" }],
      skip: 12,
      take: 12,
      // The ticket renders its category colour from this one field, and the
      // city the event belongs to from the column beside it.
      include: { event: { select: { category: true, city: true } } },
    });
  });

  it("maps the joined row into the booking the ticket shows", async () => {
    const { prisma } = prismaWithBookings([joinedRow]);

    const rows = await createBookingRepository(prisma).pageByUser(USER_ID, { skip: 0, take: 12 });

    expect(rows[0]).toMatchObject({
      id: joinedRow.id,
      eventId: EVENT_ID,
      eventCode: "GP-NEON-NIGHTS",
      tickets: 2,
      totalPaise: 299800,
      status: "confirmed",
      event: {
        code: "GP-NEON-NIGHTS",
        name: "Neon Nights: Synthwave Live",
        venue: "Jawahar Kala Kendra, Jaipur",
        city: "Jaipur",
        category: "concert",
        startsAt: new Date("2027-02-14T13:30:00.000Z"),
        imageUrl: null,
      },
    });
  });
});
