import type { RateLimiter } from "./rateLimit.js";

/**
 * NOT WIRED. The binding is correct but its counters are per Cloudflare
 * location and never combine, so it cannot enforce a global budget: 60
 * registrations spread across locations never tripped a 5/60s limit, while a
 * single-request probe with a fixed key refused at the fifth call. Production
 * counts in Postgres instead; see decisions/phase-4b-rate-limiting.md.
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
