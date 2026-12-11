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

const NEW_EVENT = {
  code: "GP-NEON-NIGHTS",
  name: "Neon Nights: Synthwave Live",
  venue: "Jawahar Kala Kendra, Jaipur",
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
