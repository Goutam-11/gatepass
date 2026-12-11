/** The port both adapters implement. `true` means the request is allowed. */
export type RateLimiter = {
  check(key: string): Promise<boolean>;
};

export type MemoryRateLimiterOptions = {
  limit: number;
  windowMs: number;
  /** Test seam: production callers use the wall clock. */
  now?: () => number;
};

type Window = { count: number; resetAt: number };

export function createMemoryRateLimiter(options: MemoryRateLimiterOptions): RateLimiter {
  const { limit, windowMs, now = Date.now } = options;
  const windows = new Map<string, Window>();

  return {
    check: async (key) => {
      const at = now();
      const window = windows.get(key);

      if (window === undefined || at >= window.resetAt) {
        windows.set(key, { count: 1, resetAt: at + windowMs });
        return true;
      }

      if (window.count >= limit) {
        return false;
      }

      window.count += 1;
      return true;
    },
  };
}
