import { beforeEach, describe, expect, it, vi } from "vitest";
import * as passwordModule from "../../src/lib/password.js";
import { createAuthService } from "../../src/auth/service.js";
import { isDomainError } from "../../src/lib/errors.js";
import { verifyAccessToken } from "../../src/lib/tokens.js";
import { FakeUserRepository } from "../support/fakeUsers.js";

/**
 * `verifyPassword` is the expensive work login must do on both failure paths, so
 * it is the thing this spec counts. Spy on the real implementation instead of
 * replacing it: the success paths keep exercising real PBKDF2, and the mock only
 * records the calls.
 */
vi.mock("../../src/lib/password.js", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../../src/lib/password.js")>();
  return { ...actual, verifyPassword: vi.fn(actual.verifyPassword) };
});

const verifyPassword = vi.mocked(passwordModule.verifyPassword);
const { hashPassword } = passwordModule;

const SECRET = "unit-test-secret-that-is-long-enough";
const PASSWORD = "s3cret-token";
/** The shape `hashPassword` emits: 100 000 iterations, 16-byte salt, 32-byte key. */
const RECORD_SHAPE = /^pbkdf2\$sha256\$100000\$[A-Za-z0-9+/]{22}==\$[A-Za-z0-9+/]{43}=$/;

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
  beforeEach(() => {
    verifyPassword.mockClear();
  });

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

  it("does one real password verification for an unknown email, exactly as for a wrong password", async () => {
    const { service } = await setup();

    await failureOf(() =>
      service.login({ email: "nobody@example.com", password: "wrong-password" }),
    );

    // An unknown email must not short-circuit before PBKDF2: that difference in
    // work is the timing side channel. Counting calls proves the work without
    // asserting wall-clock milliseconds, which would flake in CI.
    expect(verifyPassword).toHaveBeenCalledTimes(1);
    const unknownEmailCall = verifyPassword.mock.calls[0];
    if (unknownEmailCall === undefined) {
      throw new Error("expected verifyPassword to be called for an unknown email");
    }
    expect(unknownEmailCall[0]).toBe("wrong-password");
    // A dummy record of the repository's own shape costs a real 100 000
    // iterations; a record that failed to parse would return false unhashed.
    expect(unknownEmailCall[1]).toMatch(RECORD_SHAPE);

    verifyPassword.mockClear();

    await failureOf(() =>
      service.login({ email: "asha@example.com", password: "wrong-password" }),
    );

    expect(verifyPassword).toHaveBeenCalledTimes(1);
  });

  it("rejects an unknown email and a wrong password identically", async () => {
    const { service } = await setup();

    const unknownEmail = await failureOf(() =>
      service.login({ email: "nobody@example.com", password: PASSWORD }),
    );
    const wrongPassword = await failureOf(() =>
      service.login({ email: "asha@example.com", password: "wrong-password" }),
    );

    // Byte-for-byte at the service boundary, message included: the fix may not
    // branch on "was this the dummy" when it builds the response.
    expect(unknownEmail).toEqual(wrongPassword);
    expect(wrongPassword).toEqual({
      code: "INVALID_CREDENTIALS",
      status: 401,
      message: "Invalid email or password.",
    });
  });
});
