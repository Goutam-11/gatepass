import { describe, expect, it } from "vitest";
import { DuplicateEmailError } from "../../src/auth/types.js";
import { createUserRepository } from "../../src/auth/repository.js";
import type { PrismaHandle } from "../../src/db/client.js";

/**
 * The adapter's whole job is translating database failures into domain errors.
 * Drivers and ORMs do not guarantee that their error classes survive bundling,
 * and Prisma's documented `P2002` is NOT what arrives through the Neon HTTP
 * driver adapter: the observed code is the Postgres SQLSTATE `23505`. Both are
 * accepted, because the second is what production actually throws.
 */
function prismaFailingWith(error: unknown): PrismaHandle {
  return {
    user: {
      create: () => Promise.reject(error),
    },
  } as unknown as PrismaHandle;
}

const uniqueViolation = (code: string) =>
  Object.assign(new Error("duplicate key value violates unique constraint"), {
    code,
    meta: { target: ["email"] },
  });

describe("createUserRepository().create", () => {
  it("translates a Postgres unique violation (SQLSTATE 23505)", async () => {
    const repository = createUserRepository(prismaFailingWith(uniqueViolation("23505")));

    await expect(
      repository.create({ email: "taken@example.com", passwordHash: "x", role: "USER" }),
    ).rejects.toBeInstanceOf(DuplicateEmailError);
  });

  it("translates Prisma's documented P2002 as well", async () => {
    const repository = createUserRepository(prismaFailingWith(uniqueViolation("P2002")));

    await expect(
      repository.create({ email: "taken@example.com", passwordHash: "x", role: "USER" }),
    ).rejects.toBeInstanceOf(DuplicateEmailError);
  });

  it("rethrows an unrelated database failure untouched", async () => {
    const repository = createUserRepository(prismaFailingWith(uniqueViolation("P1001")));

    await expect(
      repository.create({ email: "x@example.com", passwordHash: "x", role: "USER" }),
    ).rejects.not.toBeInstanceOf(DuplicateEmailError);
  });
});
