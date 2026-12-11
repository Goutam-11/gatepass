import { DomainError } from "./errors.js";

/**
 * Codes are the human handle for an event (printed on tickets, spoken on the
 * phone), so they are normalised before they ever reach the unique index: a
 * case-only duplicate must lose to a 409, not to a database error.
 */
const CODE_PATTERN = /^[A-Z0-9-]{4,32}$/;

const INVALID_FIELD = { code: "must be 4-32 characters of A-Z, 0-9 or -" };

export function normalizeEventCode(raw: unknown): string {
  if (typeof raw !== "string") {
    throw new DomainError("EVENT_CODE_INVALID", "Event code must be text.", 400, INVALID_FIELD);
  }

  const normalized = raw.trim().toUpperCase();

  if (!CODE_PATTERN.test(normalized)) {
    throw new DomainError(
      "EVENT_CODE_INVALID",
      "Event code must be 4 to 32 characters using letters, digits or hyphens.",
      400,
      INVALID_FIELD,
    );
  }

  return normalized;
}
