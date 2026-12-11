import { createServer } from "node:http";
import { env } from "cloudflare:workers";
import { httpServerHandler } from "cloudflare:node";
import { createApp } from "./app.js";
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

export default httpServerHandler({ port: PORT });
