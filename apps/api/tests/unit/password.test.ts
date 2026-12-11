import { describe, expect, it } from "vitest";
import { hashPassword, verifyPassword } from "../../src/lib/password.js";

const PASSWORD = "correct horse battery staple";
const RECORD_SHAPE = /^pbkdf2\$sha256\$600000\$[A-Za-z0-9+/]{22}==\$[A-Za-z0-9+/]{43}=$/;

describe("hashPassword", () => {
  it("returns a self-describing pbkdf2 record", async () => {
    await expect(hashPassword(PASSWORD)).resolves.toMatch(RECORD_SHAPE);
  });

  it("salts every hash, so the same password never yields the same record", async () => {
    const [first, second] = await Promise.all([hashPassword(PASSWORD), hashPassword(PASSWORD)]);

    expect(first).not.toBe(second);
  });

  it("rejects an empty password", async () => {
    await expect(hashPassword("")).rejects.toThrowError(
      expect.objectContaining({ code: "VALIDATION", status: 400 }),
    );
  });
});

describe("verifyPassword", () => {
  it("accepts the password the record was derived from", async () => {
    const stored = await hashPassword(PASSWORD);

    await expect(verifyPassword(PASSWORD, stored)).resolves.toBe(true);
  });

  it("rejects a wrong password", async () => {
    const stored = await hashPassword(PASSWORD);

    await expect(verifyPassword(`${PASSWORD}!`, stored)).resolves.toBe(false);
  });

  it.each([
    "",
    "correct horse battery staple",
    "pbkdf2$sha256$600000$c2FsdA==",
    "pbkdf2$sha1$600000$c2FsdA==$aGFzaA==",
    "pbkdf2$sha256$not-a-number$c2FsdA==$aGFzaA==",
    "pbkdf2$sha256$600000$$aGFzaA==",
    "pbkdf2$sha256$600000$c2FsdA==$",
    "pbkdf2$sha256$600000$!!!$aGFzaA==",
  ])("returns false, without throwing, for the malformed record %j", async (stored) => {
    await expect(verifyPassword(PASSWORD, stored)).resolves.toBe(false);
  });
});
