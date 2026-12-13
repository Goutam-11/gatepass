import { createServer } from "node:http";
import { env } from "cloudflare:workers";
import { handleAsNodeRequest } from "cloudflare:node";
import { createApp } from "./app.js";
import { createPrisma } from "./db/client.js";
import { visitorHeaders } from "./geo/visitorHeaders.js";
import { pruneRateLimitWindows } from "./lib/rateLimitPrune.js";
/**
 * Secrets aren't in wrangler.jsonc, so `Env` has no members yet. The rate-limit
 * bindings are declared there, but the generated types have not been wired up,
 * so they arrive through the same cast.
 */
type Secrets = {
  DATABASE_URL?: string;
  JWT_SECRET?: string;
};

const PORT = 8080;

const bindings = env as Secrets;
const app = createApp({
  databaseUrl: bindings.DATABASE_URL ?? "",
  jwtSecret: bindings.JWT_SECRET ?? "",
  // Rate limiters are built inside createApp against Postgres: the native
  // Cloudflare binding did not enforce on this deployment.
});
const server = createServer(app);
server.listen(PORT);

/**
 * One day of grace on a 60-second window: even two missed runs delete nothing a
 * live request could still be using.
 */
const PRUNE_GRACE_MS = 24 * 60 * 60 * 1000;

/**
 * Driver errors embed the connection string, so the log scrubs it the same way
 * `scripts/db-probe.mjs` and the seed script do. Everything else is kept: the
 * code and the message are what make a production failure diagnosable.
 */
function redact(error: unknown): string {
  const detail = error instanceof Error ? `${error.name}: ${error.message}` : String(error);

  return detail.replace(/postgres(ql)?:\/\/[^\s'")]+/g, "postgresql://<redacted>");
}

/**
 * The adapter `httpServerHandler({ port: PORT })` used to be *is* this fetch:
 * `request.cf` exists here and nowhere after the bridge, so the one thing that
 * has to happen before dispatch is forwarding the visitor's city/region onto
 * the request the bridge rebuilds. Everything else — the server already
 * listening above, Static Assets, method, body and streaming — is unchanged;
 * when there is nothing to forward, the original request is dispatched as is.
 */
export default {
  async fetch(request: Request, env: unknown, ctx: ExecutionContext): Promise<Response> {
    const forwarded = forwardVisitor(request);

    return handleAsNodeRequest(PORT, forwarded, env, ctx);
  },

  /**
   * Daily prune of `rate_limit_windows`, triggered by `triggers.crons` in
   * wrangler.jsonc. One DELETE for the whole job: the Neon HTTP adapter has no
   * interactive transaction, and this needs none.
   *
   * Failure policy, chosen deliberately: log and do not retry. A missing or
   * unreachable database at 03:17 would otherwise be retried on Cloudflare's
   * schedule and turn one bad night into a storm, while the next run is 24 hours
   * away and the cutoff already keeps a day of margin — a missed run costs
   * table growth, not correctness. The opposite failure is worse: a silent
   * success would hide a broken job, so every run logs the row count and the
   * cutoff, and a failure logs at error level with `noRetry()`.
   */
  async scheduled(
    controller: ScheduledController,
    env: unknown,
    _ctx: ExecutionContext,
  ): Promise<void> {
    // Windows are 60 seconds wide. A day of grace keeps the table small without
    // ever coming near a window a live request could still be using.
    const cutoff = new Date(Date.now() - PRUNE_GRACE_MS);

    try {
      const prisma = createPrisma((env as Secrets).DATABASE_URL ?? "");
      const deleted = await pruneRateLimitWindows(prisma, cutoff);

      console.log(
        `[cron] rate_limit_windows pruned: deleted=${deleted} cutoff=${cutoff.toISOString()}`,
      );
    } catch (error) {
      console.error(
        `[cron] rate_limit_windows prune failed: cutoff=${cutoff.toISOString()} -> ${redact(error)}`,
      );
      controller.noRetry();
    }
  },
};

function forwardVisitor(request: Request): Request {
  const additions = visitorHeaders(request.cf, request.headers);

  if (Object.keys(additions).length === 0) {
    return request;
  }

  const headers = new Headers(request.headers);
  for (const [name, value] of Object.entries(additions)) {
    headers.set(name, value);
  }

  return new Request(request, { headers });
}
