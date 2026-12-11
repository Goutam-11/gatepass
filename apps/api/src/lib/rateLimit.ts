import type { Request, RequestHandler, Response } from "express";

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

/** Cloudflare only offers 10s or 60s windows; both auth limiters use 60s. */
const RETRY_AFTER_SECONDS = 60;

export function rateLimit(options: RateLimitOptions): RequestHandler {
  const { limiter, keyOf, message } = options;

  return async (req, res, next) => {
    const key = keyOf(req);

    let allowed: boolean;
    try {
      allowed = await limiter.check(key);
    } catch (error) {
      // A broken limiter must degrade to "no limiting", never to an outage.
      const detail = error instanceof Error ? `${error.name}: ${error.message}` : String(error);
      console.error(`rate limiter failed; allowing the request -> ${detail}`);
      next();
      return;
    }

    if (!allowed) {
      reject(res, message);
      return;
    }

    next();
  };
}

function reject(res: Response, message: string): void {
  res
    .status(429)
    .set("Retry-After", String(RETRY_AFTER_SECONDS))
    .json({ error: { code: "RATE_LIMITED", message } });
}
