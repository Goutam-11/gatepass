import type { Request } from "express";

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
    check: async (key) => consume(windows, key, limit, windowMs, now()),
  };
}

/** Fixed window per key: the first check opens it, and it reopens once it has elapsed. */
function consume(
  windows: Map<string, Window>,
  key: string,
  limit: number,
  windowMs: number,
  at: number,
): boolean {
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
}

/** Cloudflare puts the visitor address in a header; a plain Node socket has only `req.ip`. */
export function clientIpOf(req: Request): string {
  const header = req.header("cf-connecting-ip");
  if (header !== undefined && header.length > 0) {
    return header;
  }

  const address = req.ip;
  if (address !== undefined && address.length > 0) {
    return address;
  }

  return "unknown";
}
