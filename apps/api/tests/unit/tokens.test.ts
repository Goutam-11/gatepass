import { SignJWT, decodeJwt } from "jose";
import { describe, expect, it } from "vitest";
import {
  signAccessToken,
  verifyAccessToken,
  type TokenUser,
} from "../../src/lib/tokens.js";

const SECRET = "unit-test-secret-that-is-long-enough";
const OTHER_SECRET = "a-different-secret-of-the-same-length";

const USER: TokenUser = {
  id: "9f1c2b7e-3a4d-4c8e-9b6a-1d2e3f4a5b6c",
  role: "USER",
  email: "asha@example.com",
};

const NOT_AUTHENTICATED = expect.objectContaining({ code: "NOT_AUTHENTICATED", status: 401 });

const pastSeconds = (seconds: number): number => Math.floor(Date.now() / 1000) - seconds;

async function mintExpiredToken(): Promise<string> {
  return new SignJWT({ role: "USER", email: USER.email })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(USER.id)
    .setIssuedAt(pastSeconds(60 * 60 * 48))
    .setExpirationTime(pastSeconds(60 * 60))
    .sign(new TextEncoder().encode(SECRET));
}

function withPayload(token: string, claims: Record<string, unknown>): string {
  const [header, , signature] = token.split(".");
  const payload = btoa(JSON.stringify(claims))
    .replaceAll("+", "-")
    .replaceAll("/", "_")
    .replace(/=+$/, "");

  return `${header}.${payload}.${signature}`;
}

describe("signAccessToken", () => {
  it("round-trips the id, role and email as claims", async () => {
    const token = await signAccessToken(USER, SECRET);

    await expect(verifyAccessToken(token, SECRET)).resolves.toEqual({
      sub: USER.id,
      role: "USER",
      email: USER.email,
    });
  });

  it("expires 24 hours after it is issued", async () => {
    const token = await signAccessToken(USER, SECRET);
    const { iat, exp } = decodeJwt(token);

    expect((exp ?? 0) - (iat ?? 0)).toBe(24 * 60 * 60);
  });
});

describe("verifyAccessToken", () => {
  it("rejects an expired token", async () => {
    const expired = await mintExpiredToken();

    await expect(verifyAccessToken(expired, SECRET)).rejects.toThrowError(NOT_AUTHENTICATED);
  });

  it("rejects a token signed with another secret", async () => {
    const token = await signAccessToken(USER, SECRET);

    await expect(verifyAccessToken(token, OTHER_SECRET)).rejects.toThrowError(NOT_AUTHENTICATED);
  });

  it("rejects a token whose payload was tampered with", async () => {
    const token = await signAccessToken(USER, SECRET);
    const forged = withPayload(token, {
      sub: USER.id,
      role: "ADMIN",
      email: USER.email,
      exp: Math.floor(Date.now() / 1000) + 60,
    });

    await expect(verifyAccessToken(forged, SECRET)).rejects.toThrowError(NOT_AUTHENTICATED);
  });
});
