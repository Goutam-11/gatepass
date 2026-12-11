import type { RateLimiter } from "./rateLimit.js";

/** The shape of a Cloudflare Rate Limiting binding, kept free of `cloudflare:*` imports. */
export type RateLimitBinding = {
  limit(options: { key: string }): Promise<{ success: boolean }>;
};

export function createCloudflareRateLimiter(binding: RateLimitBinding): RateLimiter {
  return {
    check: async (key) => {
      const { success } = await binding.limit({ key });
      return success;
    },
  };
}
