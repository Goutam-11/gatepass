import { describe, expect, it } from "vitest";
import { createAuthService } from "../../src/auth/service.js";
import { verifyPassword } from "../../src/lib/password.js";
import { verifyAccessToken } from "../../src/lib/tokens.js";
import { FakeUserRepository } from "../support/fakeUsers.js";

const SECRET = "unit-test-secret-that-is-long-enough";
const PASSWORD = "s3cret-token";

function setup() {
  const users = new FakeUserRepository();

  return { users, service: createAuthService({ users, secret: SECRET }) };
}

describe("register", () => {
  it("creates a USER account and returns a token that carries the claims", async () => {
    const { users, service } = setup();

    const { token, user } = await service.register({
      email: "  Asha@Example.COM ",
      password: PASSWORD,
    });

    expect(user).toEqual({ id: expect.any(String), email: "asha@example.com", role: "USER" });
    await expect(verifyAccessToken(token, SECRET)).resolves.toEqual({
      sub: user.id,
      role: "USER",
      email: "asha@example.com",
    });
    expect(users.rows).toHaveLength(1);
  });

  it("stores a password hash, never the password itself", async () => {
    const { users, service } = setup();

    await service.register({ email: "asha@example.com", password: PASSWORD });
    const stored = users.rows[0]?.passwordHash ?? "";

    expect(stored).not.toContain(PASSWORD);
    await expect(verifyPassword(PASSWORD, stored)).resolves.toBe(true);
  });

  it.each(["", "short", "1234567"])("rejects the weak password %j", async (password) => {
    const { users, service } = setup();

    await expect(
      service.register({ email: "asha@example.com", password }),
    ).rejects.toThrowError(expect.objectContaining({ code: "VALIDATION", status: 400 }));
    expect(users.rows).toHaveLength(0);
  });

  it("accepts a password of exactly eight characters", async () => {
    const { service } = setup();

    await expect(
      service.register({ email: "asha@example.com", password: "12345678" }),
    ).resolves.toMatchObject({ user: { role: "USER" } });
  });

  it.each([undefined, null, 42, {}])("rejects the absent or non-text password %j", async (password) => {
    const { service } = setup();

    await expect(
      service.register({ email: "asha@example.com", password }),
    ).rejects.toThrowError(expect.objectContaining({ code: "VALIDATION", status: 400 }));
  });

  it.each([undefined, null, "", "   ", 42])("rejects the absent or blank email %j", async (email) => {
    const { service } = setup();

    await expect(service.register({ email, password: PASSWORD })).rejects.toThrowError(
      expect.objectContaining({ code: "VALIDATION", status: 400 }),
    );
  });

  it("rejects an email that is already registered, ignoring case and padding", async () => {
    const { users, service } = setup();
    await service.register({ email: "asha@example.com", password: PASSWORD });

    await expect(
      service.register({ email: "  ASHA@example.com ", password: PASSWORD }),
    ).rejects.toThrowError(expect.objectContaining({ code: "EMAIL_TAKEN", status: 409 }));
    expect(users.rows).toHaveLength(1);
  });
});
