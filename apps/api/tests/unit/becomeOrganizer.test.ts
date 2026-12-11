import { describe, expect, it } from "vitest";
import { createAuthService } from "../../src/auth/service.js";
import { hashPassword } from "../../src/lib/password.js";
import { verifyAccessToken, type Role } from "../../src/lib/tokens.js";
import { FakeUserRepository } from "../support/fakeUsers.js";

const SECRET = "unit-test-secret-that-is-long-enough";

async function setup(role: Role) {
  const users = new FakeUserRepository();
  users.rows.push({
    id: "user-1",
    email: "asha@example.com",
    passwordHash: await hashPassword("s3cret-token"),
    role,
  });

  return { users, service: createAuthService({ users, secret: SECRET }) };
}

describe("becomeOrganizer", () => {
  it("promotes a USER and returns a token carrying the new role", async () => {
    const { users, service } = await setup("USER");

    const { token, user } = await service.becomeOrganizer("user-1");

    expect(user).toEqual({ id: "user-1", email: "asha@example.com", role: "ORGANIZER" });
    await expect(verifyAccessToken(token, SECRET)).resolves.toEqual({
      sub: "user-1",
      role: "ORGANIZER",
      email: "asha@example.com",
    });
    expect(users.rows[0]?.role).toBe("ORGANIZER");
  });

  it("is idempotent for an existing ORGANIZER", async () => {
    const { users, service } = await setup("ORGANIZER");

    const { token, user } = await service.becomeOrganizer("user-1");

    expect(user.role).toBe("ORGANIZER");
    await expect(verifyAccessToken(token, SECRET)).resolves.toMatchObject({ role: "ORGANIZER" });
    expect(users.rows[0]?.role).toBe("ORGANIZER");
  });

  it("never demotes an ADMIN", async () => {
    const { users, service } = await setup("ADMIN");

    const { token, user } = await service.becomeOrganizer("user-1");

    expect(user.role).toBe("ADMIN");
    await expect(verifyAccessToken(token, SECRET)).resolves.toMatchObject({ role: "ADMIN" });
    expect(users.rows[0]?.role).toBe("ADMIN");
  });

  it("refuses an account that no longer exists", async () => {
    const { service } = await setup("USER");

    await expect(service.becomeOrganizer("user-404")).rejects.toThrowError(
      expect.objectContaining({ code: "NOT_AUTHENTICATED", status: 401 }),
    );
  });
});
