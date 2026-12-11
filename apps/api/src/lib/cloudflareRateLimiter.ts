import type { RateLimiter } from "./rateLimit.js";

/**
 * NOT WIRED. Kept because it is the documented Cloudflare path and its tests
 * describe the intended contract, but on this deployment the binding answered
 * `{ success: true }` for every request — 60 parallel registrations against a
 * limit of 5, and even a limit of 1. Production counts in Postgres instead; see
 * decisions/phase-4b-rate-limiting.md.
 */

/** The shape of a Cloudflare Rate Limiting binding, kept free of `cloudflare:*` imports. */
export type RateLimitBinding = {
  limit(options: { key: string }): Promise<{ success: boolean }>;
};

export function createCloudflareRateLimiter(binding: RateLimitBinding): RateLimiter {
  return {
    check: async (key) => (await binding.limit({ key })).success,
  };
}
