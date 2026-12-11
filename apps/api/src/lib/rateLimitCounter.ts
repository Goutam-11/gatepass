import type { PrismaHandle } from "../db/client.js";
import type { WindowCounter } from "./postgresRateLimiter.js";

/**
 * One statement per request: insert the first hit for a window, or bump the
 * existing row. `ON CONFLICT ... DO UPDATE ... RETURNING` makes the read and the
 * write the same operation, which is what makes the limit hold under concurrency.
 */
export function createWindowCounter(prisma: PrismaHandle): WindowCounter {
  return {
    record: async (bucket, windowStart) => {
      const rows = await prisma.$queryRaw<Array<{ hits: number }>>`
        INSERT INTO rate_limit_windows (bucket, window_start, hits)
        VALUES (${bucket}, ${windowStart}, 1)
        ON CONFLICT (bucket, window_start)
        DO UPDATE SET hits = rate_limit_windows.hits + 1
        RETURNING hits
      `;

      return rows[0]?.hits ?? 1;
    },
  };
}
