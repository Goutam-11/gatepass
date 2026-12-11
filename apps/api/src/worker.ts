import { createServer } from "node:http";
import { env } from "cloudflare:workers";
import { httpServerHandler } from "cloudflare:node";
import { createApp } from "./app.js";
import { createCloudflareRateLimiter, type RateLimitBinding } from "./lib/cloudflareRateLimiter.js";

/**
 * Secrets aren't in wrangler.jsonc, so `Env` has no members yet. The rate-limit
 * bindings are declared there, but the generated types have not been wired up,
 * so they arrive through the same cast.
 */
type Secrets = {
  DATABASE_URL?: string;
  JWT_SECRET?: string;
  REGISTER_LIMITER: RateLimitBinding;
  LOGIN_LIMITER: RateLimitBinding;
};

const PORT = 8080;

const bindings = env as Secrets;
const app = createApp({
  databaseUrl: bindings.DATABASE_URL ?? "",
  jwtSecret: bindings.JWT_SECRET ?? "",
  // Production never runs unlimited: both bindings are declared in wrangler.jsonc.
  limiters: {
    register: createCloudflareRateLimiter(bindings.REGISTER_LIMITER),
    login: createCloudflareRateLimiter(bindings.LOGIN_LIMITER),
  },
});
const server = createServer(app);
server.listen(PORT);

export default httpServerHandler({ port: PORT });
