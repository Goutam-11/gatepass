import type { PrismaHandle } from "../db/client.js";

/**
 * One statement, one table: delete every rate-limit window that closed before
 * `before`. Windows are 60 seconds wide, so the caller's cutoff is a grace
 * period, not a correctness bound — a live window is never in range.
 *
 * The count is returned rather than swallowed because the scheduled handler logs
 * it: a prune that deletes nothing and a prune that never ran must not look the
 * same in the log.
 */
export async function pruneRateLimitWindows(
  prisma: PrismaHandle,
  before: Date,
): Promise<number> {
  return prisma.$executeRaw`
    DELETE FROM rate_limit_windows
    WHERE window_start < ${before}
  `;
}
