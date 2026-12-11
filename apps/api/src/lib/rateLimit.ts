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

export function createMemoryRateLimiter(options: MemoryRateLimiterOptions): RateLimiter {
  return {
    check: async () => true,
  };
}
