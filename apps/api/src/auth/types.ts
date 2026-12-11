import type { RateLimiter } from "../lib/rateLimit.js";
import type { Role } from "../lib/tokens.js";

export type RegisterInput = { email: unknown; password: unknown };
export type LoginInput = RegisterInput;

export type PublicUser = { id: string; email: string; role: Role };

export type AuthResult = { token: string; user: PublicUser };

export type UserRecord = { id: string; email: string; passwordHash: string; role: Role };

export type NewUserRecord = { email: string; passwordHash: string; role: Role };

/**
 * The repository signals a lost race for the unique email index with its own
 * error type; mapping it to a domain error is the service's job, not the
 * database adapter's.
 */
export class DuplicateEmailError extends Error {
  constructor(email: string) {
    super(`A user already exists with email ${email}.`);
    this.name = "DuplicateEmailError";
  }
}

export type UserRepository = {
  create(input: NewUserRecord): Promise<UserRecord>;
  findByEmail(email: string): Promise<UserRecord | null>;
  findById(id: string): Promise<UserRecord | null>;
  updateRole(id: string, role: Role): Promise<UserRecord>;
};

export type AuthServiceDeps = { users: UserRepository; secret: string };

export type AuthLimiters = { register: RateLimiter; login: RateLimiter };

export type AuthService = {
  register(input: RegisterInput): Promise<AuthResult>;
  login(input: LoginInput): Promise<AuthResult>;
  becomeOrganizer(userId: string): Promise<AuthResult>;
};
