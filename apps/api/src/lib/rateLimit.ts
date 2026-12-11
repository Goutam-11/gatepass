import type { Request, RequestHandler } from "express";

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
  const candidates = [req.header("cf-connecting-ip"), req.ip];
  return candidates.find((candidate): candidate is string => nonEmpty(candidate)) ?? "unknown";
}

function nonEmpty(value: string | undefined): value is string {
  return value !== undefined && value.length > 0;
}

export type RateLimitOptions = {
  limiter: RateLimiter;
  keyOf: (req: Request) => string;
  message: string;
};

export function rateLimit(_options: RateLimitOptions): RequestHandler {
  return (_req, _res, next) => {
    next();
  };
}
