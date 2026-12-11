import { Prisma } from "../generated/prisma/client.js";
import type { User as UserModel } from "../generated/prisma/client.js";
import type { PrismaHandle } from "../db/client.js";
import type { Role } from "../lib/tokens.js";
import {
  DuplicateEmailError,
  type NewUserRecord,
  type UserRecord,
  type UserRepository,
} from "./types.js";

/** Postgres is the source of truth; this adapter only translates rows and the unique-index race. */
export function createUserRepository(prisma: PrismaHandle): UserRepository {
  return {
    async create(input: NewUserRecord): Promise<UserRecord> {
      try {
        return toRecord(await prisma.user.create({ data: input }));
      } catch (error) {
        if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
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
