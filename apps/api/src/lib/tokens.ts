import { SignJWT, jwtVerify } from "jose";
import { DomainError } from "./errors.js";

const ALGORITHM = "HS256";
const LIFETIME = "24h";

export const ROLES = ["USER", "ORGANIZER", "ADMIN"] as const;
export type Role = (typeof ROLES)[number];

export type TokenUser = {
  id: string;
  role: Role;
  email: string;
};

export type AccessTokenClaims = {
  sub: string;
  role: Role;
  email: string;
};

const signingKey = (secret: string): Uint8Array => new TextEncoder().encode(secret);

const notAuthenticated = (): DomainError =>
  new DomainError("NOT_AUTHENTICATED", "Your session is not valid. Sign in again.", 401);

const isRole = (value: unknown): value is Role =>
  typeof value === "string" && (ROLES as readonly string[]).includes(value);

async function verifiedPayload(
  token: string,
  secret: string,
): Promise<Record<string, unknown>> {
  try {
    const { payload } = await jwtVerify(token, signingKey(secret), { algorithms: [ALGORITHM] });
    return payload;
  } catch {
    throw notAuthenticated();
  }
}

export async function signAccessToken(user: TokenUser, secret: string): Promise<string> {
  return new SignJWT({ role: user.role, email: user.email })
    .setProtectedHeader({ alg: ALGORITHM })
    .setSubject(user.id)
    .setIssuedAt()
    .setExpirationTime(LIFETIME)
    .sign(signingKey(secret));
}

export async function verifyAccessToken(
  token: string,
  secret: string,
): Promise<AccessTokenClaims> {
  const { sub, role, email } = await verifiedPayload(token, secret);
  if (typeof sub !== "string" || typeof email !== "string" || !isRole(role)) {
    throw notAuthenticated();
  }

  return { sub, role, email };
}
