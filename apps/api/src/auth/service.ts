import { DomainError } from "../lib/errors.js";
import { DUMMY_PASSWORD_HASH, hashPassword, verifyPassword } from "../lib/password.js";
import { signAccessToken, type Role } from "../lib/tokens.js";
import { assertEmailFormat, assertPasswordStrength, normalizeEmail } from "./credentials.js";
import {
  DuplicateEmailError,
  type AuthResult,
  type AuthService,
  type AuthServiceDeps,
  type LoginInput,
  type NewUserRecord,
  type PublicUser,
  type RegisterInput,
  type UserRecord,
  type UserRepository,
} from "./types.js";

/** Becoming an organizer is a one-way promotion; a table keeps the three rows auditable. */
const ORGANIZER_UPGRADE: Record<Role, Role> = {
  USER: "ORGANIZER",
  ORGANIZER: "ORGANIZER",
  ADMIN: "ADMIN",
};

export function createAuthService({ users, secret }: AuthServiceDeps): AuthService {
  return {
    async register({ email, password }: RegisterInput): Promise<AuthResult> {
      const user = await persistNewUser(users, {
        // Account creation refuses a malformed address before it hashes
        // anything; `login` uses `normalizeEmail` alone (see credentials.ts).
        email: assertEmailFormat(normalizeEmail(email)),
        passwordHash: await hashPassword(assertPasswordStrength(password)),
        role: "USER",
      });

      return issueSession(user, secret);
    },

    async login({ email, password }: LoginInput): Promise<AuthResult> {
      const user = await users.findByEmail(normalizeEmail(email));
      // One call site, one derivation per attempt: an unknown email verifies
      // against a fixed dummy record so it costs the same PBKDF2 work as a
      // wrong password. Without this the short-circuit leaks account existence
      // through response time, the one signal the identical 401 does not cover.
      // The response still depends only on the outcome, never on which record
      // was verified.
      const storedHash = user?.passwordHash ?? DUMMY_PASSWORD_HASH;
      const matches = typeof password === "string" && (await verifyPassword(password, storedHash));

      if (user === null || !matches) {
        throw new DomainError("INVALID_CREDENTIALS", "Invalid email or password.", 401);
      }

      return issueSession(user, secret);
    },

    async becomeOrganizer(userId: string): Promise<AuthResult> {
      const user = await users.findById(userId);
      if (user === null) {
        throw new DomainError("NOT_AUTHENTICATED", "Your session is not valid. Sign in again.", 401);
      }

      const role = ORGANIZER_UPGRADE[user.role];
      const promoted = role === user.role ? user : await users.updateRole(user.id, role);

      return issueSession(promoted, secret);
    },
  };
}

function toPublicUser({ id, email, role }: UserRecord): PublicUser {
  return { id, email, role };
}

async function issueSession(user: UserRecord, secret: string): Promise<AuthResult> {
  const publicUser = toPublicUser(user);

  return { token: await signAccessToken(publicUser, secret), user: publicUser };
}

async function persistNewUser(
  users: UserRepository,
  input: NewUserRecord,
): Promise<UserRecord> {
  try {
    return await users.create(input);
  } catch (error) {
    if (error instanceof DuplicateEmailError) {
      throw new DomainError("EMAIL_TAKEN", "That email is already registered.", 409, {
        email: "is already registered",
      });
    }
    throw error;
  }
}
