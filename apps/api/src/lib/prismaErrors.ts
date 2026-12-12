/**
 * Unique-constraint violations, identified structurally.
 *
 * Two codes mean the same thing here. Through the Neon HTTP driver adapter the
 * Postgres SQLSTATE `23505` is what actually arrives; `P2002` is Prisma's
 * documented code and may be raised client-side. `instanceof
 * PrismaClientKnownRequestError` is not an option: the client is bundled into
 * the Worker and class identity does not survive bundling, which once turned a
 * duplicate email into a 500 in production.
 */
const UNIQUE_VIOLATION_CODES = new Set(["23505", "P2002"]);

export function isUniqueViolation(error: unknown): boolean {
  return hasCode(error, UNIQUE_VIOLATION_CODES);
}

/**
 * A foreign-key violation. Through the Neon HTTP driver it arrives as the
 * Postgres SQLSTATE `23503`; Prisma documents `P2003` and may raise it itself.
 * Used by the event delete: the `RESTRICT` booking key makes "still booked" an
 * error rather than a silent cascade.
 */
const FOREIGN_KEY_VIOLATION_CODES = new Set(["23503", "P2003"]);

export function isForeignKeyViolation(error: unknown): boolean {
  return hasCode(error, FOREIGN_KEY_VIOLATION_CODES);
}

/**
 * Prisma's "record not found" for an update or delete. Kept structural for the
 * same reason as above: this file must not depend on a class that bundling can
 * change.
 */
export function isMissingRecord(error: unknown): boolean {
  return codeOf(error) === "P2025";
}

function hasCode(error: unknown, codes: ReadonlySet<string>): boolean {
  const code = codeOf(error);
  return code !== undefined && codes.has(code);
}

function codeOf(error: unknown): string | undefined {
  return typeof error === "object" && error !== null
    ? String((error as { code?: unknown }).code)
    : undefined;
}
