import { describe, expect, it } from "vitest";
import { createMemoryRateLimiter } from "../../src/lib/rateLimit.js";

describe("createMemoryRateLimiter", () => {
  it("allows exactly limit checks and rejects the next", async () => {
    const limiter = createMemoryRateLimiter({ limit: 3, windowMs: 60_000 });

    await expect(limiter.check("203.0.113.1")).resolves.toBe(true);
    await expect(limiter.check("203.0.113.1")).resolves.toBe(true);
    await expect(limiter.check("203.0.113.1")).resolves.toBe(true);
    await expect(limiter.check("203.0.113.1")).resolves.toBe(false);
  });

  it("reopens the budget once the window elapses", async () => {
    let now = 1_000;
    const limiter = createMemoryRateLimiter({ limit: 1, windowMs: 1_000, now: () => now });

    await expect(limiter.check("203.0.113.1")).resolves.toBe(true);
    await expect(limiter.check("203.0.113.1")).resolves.toBe(false);

    now = 1_999;
    await expect(limiter.check("203.0.113.1")).resolves.toBe(false);

    now = 2_000;
    await expect(limiter.check("203.0.113.1")).resolves.toBe(true);
  });

  it("keeps a separate budget per key", async () => {
    const limiter = createMemoryRateLimiter({ limit: 1, windowMs: 60_000 });

    await expect(limiter.check("203.0.113.1")).resolves.toBe(true);
    await expect(limiter.check("198.51.100.7")).resolves.toBe(true);
    await expect(limiter.check("203.0.113.1")).resolves.toBe(false);
  });
});
