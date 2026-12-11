import { DomainError } from "../lib/errors.js";

const MIN_PASSWORD_LENGTH = 8;

const INVALID_EMAIL_FIELD = { email: "is required" };
const WEAK_PASSWORD_FIELD = { password: `must be at least ${MIN_PASSWORD_LENGTH} characters` };

/** Emails are compared exactly, so normalise once, before both lookup and insert. */
export function normalizeEmail(raw: unknown): string {
  if (typeof raw !== "string") {
    throw new DomainError("VALIDATION", "Email is required.", 400, INVALID_EMAIL_FIELD);
  }

  const email = raw.trim().toLowerCase();
  if (email.length === 0) {
    throw new DomainError("VALIDATION", "Email is required.", 400, INVALID_EMAIL_FIELD);
  }

  return email;
}

export function assertPasswordStrength(raw: unknown): string {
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
