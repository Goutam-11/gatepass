import { DomainError } from "../lib/errors.js";
import { hashPassword } from "../lib/password.js";
import { signAccessToken } from "../lib/tokens.js";
import { assertPasswordStrength, normalizeEmail } from "./credentials.js";
import {
  DuplicateEmailError,
  type AuthResult,
  type AuthService,
  type AuthServiceDeps,
  type PublicUser,
  type RegisterInput,
  type UserRecord,
} from "./types.js";

export function createAuthService({ users, secret }: AuthServiceDeps): AuthService {
  async function issueToken(user: UserRecord): Promise<AuthResult> {
    const publicUser = toPublicUser(user);

    return { token: await signAccessToken(publicUser, secret), user: publicUser };
  }

  return {
    async register({ email, password }: RegisterInput): Promise<AuthResult> {
      const normalizedEmail = normalizeEmail(email);
      const passwordHash = await hashPassword(assertPasswordStrength(password));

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
