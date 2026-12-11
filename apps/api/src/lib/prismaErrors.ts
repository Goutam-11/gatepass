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
  return (
    typeof error === "object" &&
    error !== null &&
    UNIQUE_VIOLATION_CODES.has(String((error as { code?: unknown }).code))
  );
}
