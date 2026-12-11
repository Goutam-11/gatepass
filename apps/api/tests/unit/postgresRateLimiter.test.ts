import { describe, expect, it } from "vitest";
import {
  createPostgresRateLimiter,
  type WindowCounter,
} from "../../src/lib/postgresRateLimiter.js";

/** Records every call so the test can assert the windowing, not just the verdict. */
function fakeCounter(): WindowCounter & { calls: Array<{ bucket: string; at: number }> } {
  const counts = new Map<string, number>();
  const calls: Array<{ bucket: string; at: number }> = [];

  return {
    calls,
    record: async (bucket, windowStart) => {
      calls.push({ bucket, at: windowStart.getTime() });
      const next = (counts.get(bucket) ?? 0) + 1;
      counts.set(bucket, next);
      return next;
    },
  };
}

const AT = Date.parse("2026-12-11T12:00:00.000Z");

describe("createPostgresRateLimiter", () => {
  it("allows exactly the configured number of requests", async () => {
    const limiter = createPostgresRateLimiter({
      counter: fakeCounter(),
      limit: 3,
      windowSeconds: 60,
      scope: "login",
      now: () => AT,
    });

    await expect(limiter.check("1.2.3.4")).resolves.toBe(true);
    await expect(limiter.check("1.2.3.4")).resolves.toBe(true);
    await expect(limiter.check("1.2.3.4")).resolves.toBe(true);
    await expect(limiter.check("1.2.3.4")).resolves.toBe(false);
  });

  it("gives each client its own budget", async () => {
    const limiter = createPostgresRateLimiter({
      counter: fakeCounter(),
      limit: 1,
      windowSeconds: 60,
      scope: "login",
      now: () => AT,
    });

    await expect(limiter.check("1.2.3.4")).resolves.toBe(true);
    await expect(limiter.check("1.2.3.4")).resolves.toBe(false);
    await expect(limiter.check("5.6.7.8")).resolves.toBe(true);
  });

  it("scopes buckets so one limiter cannot spend another's budget", async () => {
    const counter = fakeCounter();
    const register = createPostgresRateLimiter({
      counter,
      limit: 1,
      windowSeconds: 60,
      scope: "register",
      now: () => AT,
    });

    await register.check("1.2.3.4");
    expect(counter.calls[0]?.bucket).toBe("register:1.2.3.4");
  });

  it("uses the same window inside a minute and a new one after it", async () => {
    const counter = fakeCounter();
    let clock = AT;
    const limiter = createPostgresRateLimiter({
      counter,
      limit: 5,
      windowSeconds: 60,
      scope: "login",
      now: () => clock,
    });

    await limiter.check("1.2.3.4");
    clock = AT + 30_000;
    await limiter.check("1.2.3.4");
    clock = AT + 60_000;
    await limiter.check("1.2.3.4");

    const starts = counter.calls.map((call) => call.at);
    expect(starts[0]).toBe(Date.parse("2026-12-11T12:00:00.000Z"));
    expect(starts[1]).toBe(Date.parse("2026-12-11T12:00:00.000Z"));
    expect(starts[2]).toBe(Date.parse("2026-12-11T12:01:00.000Z"));
  });

  it("fails open when the counter is unavailable", async () => {
    const limiter = createPostgresRateLimiter({
      counter: { record: () => Promise.reject(new Error("database down")) },
      limit: 1,
      windowSeconds: 60,
      scope: "login",
      now: () => AT,
    });

    await expect(limiter.check("1.2.3.4")).resolves.toBe(true);
  });
});
