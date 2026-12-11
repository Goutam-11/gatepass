import type { RateLimiter } from "./rateLimit.js";

/**
 * A single atomic increment, returning the new count for that window.
 * The database does the counting so that two concurrent requests cannot both
 * read "under the limit" and both proceed.
 */
export type WindowCounter = {
  record(bucket: string, windowStart: Date): Promise<number>;
};

export type PostgresRateLimiterOptions = {
  counter: WindowCounter;
  limit: number;
  windowSeconds: number;
  /** Keeps separate limiters from spending each other's budget. */
  scope: string;
  /** Test seam; production uses the wall clock. */
  now?: () => number;
};

/**
 * Enforces a fixed window in Postgres rather than in a Cloudflare colo.
 *
 * The native Cloudflare Rate Limiting binding was wired first and observed to
 * answer `{ success: true }` for every request on this deployment — including
 * 60 parallel registrations against a limit of 5, and even at a limit of 1.
 * A limiter that silently allows everything is worse than no limiter, so the
 * counter lives where the rest of the truth lives.
 */
export function createPostgresRateLimiter({
  counter,
  limit,
  windowSeconds,
  scope,
  now = Date.now,
}: PostgresRateLimiterOptions): RateLimiter {
  const windowMs = windowSeconds * 1000;

  return {
    check: async (key) => {
      const windowStart = new Date(Math.floor(now() / windowMs) * windowMs);

      try {
        const hits = await counter.record(`${scope}:${key}`, windowStart);
        return hits <= limit;
      } catch (error) {
        // Fail open, like the middleware: a database hiccup must not lock the
        // whole world out of logging in.
        const detail = error instanceof Error ? `${error.name}: ${error.message}` : String(error);
        console.error(`rate limit counter unavailable; allowing request -> ${detail}`);
        return true;
      }
    },
  };
}
