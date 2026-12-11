import { describe, expect, it } from "vitest";
import { createAuthService } from "../../src/auth/service.js";
import { isDomainError } from "../../src/lib/errors.js";
import { hashPassword } from "../../src/lib/password.js";
import { verifyAccessToken } from "../../src/lib/tokens.js";
import { FakeUserRepository } from "../support/fakeUsers.js";

const SECRET = "unit-test-secret-that-is-long-enough";
const PASSWORD = "s3cret-token";

async function setup() {
  const users = new FakeUserRepository();
  users.rows.push({
    id: "user-1",
    email: "asha@example.com",
    passwordHash: await hashPassword(PASSWORD),
    role: "USER",
  });

  return { users, service: createAuthService({ users, secret: SECRET }) };
}

async function failureOf(
  run: () => Promise<unknown>,
): Promise<{ code: string; status: number; message: string }> {
  try {
    await run();
  } catch (error) {
    if (isDomainError(error)) {
      return { code: error.code, status: error.status, message: error.message };
    }
    throw error;
  }

  throw new Error("expected the login attempt to fail");
}

describe("login", () => {
  it("returns a token for the right password, whatever the email's casing", async () => {
    const { service } = await setup();

    const { token, user } = await service.login({
      email: "  ASHA@Example.com ",
      password: PASSWORD,
    });

    expect(user).toEqual({ id: "user-1", email: "asha@example.com", role: "USER" });
    await expect(verifyAccessToken(token, SECRET)).resolves.toEqual({
      sub: "user-1",
      role: "USER",
      email: "asha@example.com",
    });
  });

  it("rejects an unknown email and a wrong password identically", async () => {
    const { service } = await setup();

    const unknownEmail = await failureOf(() =>
      service.login({ email: "nobody@example.com", password: PASSWORD }),
    );
    const wrongPassword = await failureOf(() =>
      service.login({ email: "asha@example.com", password: "wrong-password" }),
    );

    expect(unknownEmail).toEqual({
      code: "INVALID_CREDENTIALS",
      status: 401,
      message: wrongPassword.message,
    });
    expect(wrongPassword.code).toBe("INVALID_CREDENTIALS");
    expect(wrongPassword.status).toBe(401);
  });
});
