import { describe, expect, it } from "vitest";
import {
  createCloudflareRateLimiter,
  type RateLimitBinding,
} from "../../src/lib/cloudflareRateLimiter.js";

describe("createCloudflareRateLimiter", () => {
  it("translates the binding's success flag", async () => {
    const keys: string[] = [];
    const binding: RateLimitBinding = {
      limit: async ({ key }) => {
        keys.push(key);
        return { success: key !== "blocked" };
      },
    };

    const limiter = createCloudflareRateLimiter(binding);

    await expect(limiter.check("allowed")).resolves.toBe(true);
    await expect(limiter.check("blocked")).resolves.toBe(false);
    expect(keys).toEqual(["allowed", "blocked"]);
  });

  it("propagates a binding failure to the caller", async () => {
    const binding: RateLimitBinding = {
      limit: () => Promise.reject(new Error("binding unavailable")),
    };

    const limiter = createCloudflareRateLimiter(binding);

    await expect(limiter.check("203.0.113.1")).rejects.toThrow("binding unavailable");
  });
});
