import {
  DuplicateEmailError,
  type NewUserRecord,
  type UserRecord,
  type UserRepository,
} from "../../src/auth/types.js";
import type { Role } from "../../src/lib/tokens.js";

/** An in-memory stand-in for the Prisma repository, including its unique email index. */
export class FakeUserRepository implements UserRepository {
  readonly rows: UserRecord[] = [];
  private nextId = 1;

  async create(input: NewUserRecord): Promise<UserRecord> {
    if (this.rows.some((row) => row.email === input.email)) {
      throw new DuplicateEmailError(input.email);
    }

    const row: UserRecord = { id: `user-${this.nextId}`, ...input };
    this.nextId += 1;
    this.rows.push(row);

    return row;
  }

  async findByEmail(email: string): Promise<UserRecord | null> {
    return this.rows.find((row) => row.email === email) ?? null;
  }

  async findById(id: string): Promise<UserRecord | null> {
    return this.rows.find((row) => row.id === id) ?? null;
  }

  async updateRole(id: string, role: Role): Promise<UserRecord> {
    const row = this.rows.find((candidate) => candidate.id === id);
    if (row === undefined) {
      throw new Error(`No such user: ${id}`);
    }

    row.role = role;
    return row;
  }
}
