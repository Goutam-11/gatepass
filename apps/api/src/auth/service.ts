import { DomainError } from "../lib/errors.js";
import { hashPassword } from "../lib/password.js";
import { signAccessToken } from "../lib/tokens.js";
import {
  DuplicateEmailError,
  type AuthResult,
  type AuthService,
  type AuthServiceDeps,
  type PublicUser,
  type RegisterInput,
  type UserRecord,
} from "./types.js";

const MIN_PASSWORD_LENGTH = 8;

const INVALID_EMAIL_FIELD = { email: "is required" };
const WEAK_PASSWORD_FIELD = { password: `must be at least ${MIN_PASSWORD_LENGTH} characters` };

export function createAuthService({ users, secret }: AuthServiceDeps): AuthService {
  async function issueToken(user: UserRecord): Promise<AuthResult> {
    const publicUser = toPublicUser(user);

    return { token: await signAccessToken(publicUser, secret), user: publicUser };
  }

  return {
    async register({ email, password }: RegisterInput): Promise<AuthResult> {
      const normalizedEmail = normalizeEmail(email);
      const passwordHash = await hashPassword(assertStrongPassword(password));

      let user: UserRecord;
      try {
        user = await users.create({ email: normalizedEmail, passwordHash, role: "USER" });
      } catch (error) {
        if (error instanceof DuplicateEmailError) {
          throw new DomainError("EMAIL_TAKEN", "That email is already registered.", 409, {
            email: "is already registered",
          });
        }
        throw error;
      }

      return issueToken(user);
    },

    async login(): Promise<AuthResult> {
      throw new Error("not implemented");
    },

    async becomeOrganizer(): Promise<AuthResult> {
      throw new Error("not implemented");
    },
  };
}

function toPublicUser({ id, email, role }: UserRecord): PublicUser {
  return { id, email, role };
}

function normalizeEmail(raw: unknown): string {
  if (typeof raw !== "string") {
    throw new DomainError("VALIDATION", "Email is required.", 400, INVALID_EMAIL_FIELD);
  }

  const email = raw.trim().toLowerCase();
  if (email.length === 0) {
    throw new DomainError("VALIDATION", "Email is required.", 400, INVALID_EMAIL_FIELD);
  }

  return email;
}

function assertStrongPassword(raw: unknown): string {
  if (typeof raw !== "string" || raw.length < MIN_PASSWORD_LENGTH) {
    throw new DomainError(
      "VALIDATION",
      `Password must be at least ${MIN_PASSWORD_LENGTH} characters.`,
      400,
      WEAK_PASSWORD_FIELD,
    );
  }

  return raw;
}
