import { DomainError } from "../lib/errors.js";

const MIN_PASSWORD_LENGTH = 8;

/**
 * Deliberately loose: no whitespace, one `@`, and a dot in the domain. It
 * rejects `not-an-email`, `asha@` and `asha@example`, and accepts every
 * ordinary address — plus tags, subdomains and long TLDs. Anything stricter
 * starts refusing addresses real people use, and the address is the account's
 * only identifier.
 */
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const INVALID_EMAIL_FIELD = { email: "is required" };
const MALFORMED_EMAIL_FIELD = { email: "is not a valid email" };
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

/**
 * Account creation only. Login deliberately does not call this: an unknown or
 * malformed address there already answers `401 INVALID_CREDENTIALS`, and a
 * distinguishable 400 would tell an attacker which strings are accounts.
 *
 * "is required" would be untrue for a value the caller did send, so the field
 * message differs from `INVALID_EMAIL_FIELD` while the envelope, the code and
 * the `email` key are the existing ones.
 */
export function assertEmailFormat(email: string): string {
  if (!EMAIL_PATTERN.test(email)) {
    throw new DomainError("VALIDATION", "Email is not valid.", 400, MALFORMED_EMAIL_FIELD);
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
