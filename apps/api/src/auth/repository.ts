import type { User as UserModel } from "../generated/prisma/client.js";
import type { PrismaHandle } from "../db/client.js";
import type { Role } from "../lib/tokens.js";
import {
  DuplicateEmailError,
  type NewUserRecord,
  type UserRecord,
  type UserRepository,
} from "./types.js";

/**
 * Identified structurally, not with `instanceof Prisma.PrismaClientKnownRequestError`:
 * the client is bundled into the Worker, and a class identity that does not
 * survive bundling turns a duplicate email into a 500 (observed in production
 * before this test existed).
 *
 * Prisma's documented `P2002` is not what arrives here — through the Neon HTTP
 * driver adapter the Postgres SQLSTATE `23505` is passed through instead, which
 * is why both are accepted.
 */
const UNIQUE_VIOLATION_CODES = new Set(["23505", "P2002"]);

const isUniqueViolation = (error: unknown): boolean =>
  typeof error === "object" &&
  error !== null &&
  UNIQUE_VIOLATION_CODES.has(String((error as { code?: unknown }).code));

/** Postgres is the source of truth; this adapter only translates rows and the unique-index race. */
export function createUserRepository(prisma: PrismaHandle): UserRepository {
  return {
    async create(input: NewUserRecord): Promise<UserRecord> {
      try {
        return toRecord(await prisma.user.create({ data: input }));
      } catch (error) {
        if (isUniqueViolation(error)) {
          throw new DuplicateEmailError(input.email);
        }
        throw error;
      }
    },

    async findByEmail(email: string): Promise<UserRecord | null> {
      const row = await prisma.user.findUnique({ where: { email } });
      return row === null ? null : toRecord(row);
    },

    async findById(id: string): Promise<UserRecord | null> {
      const row = await prisma.user.findUnique({ where: { id } });
      return row === null ? null : toRecord(row);
    },

    async updateRole(id: string, role: Role): Promise<UserRecord> {
      return toRecord(await prisma.user.update({ where: { id }, data: { role } }));
    },
  };
}

function toRecord({ id, email, passwordHash, role }: UserModel): UserRecord {
  return { id, email, passwordHash, role };
}
