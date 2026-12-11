import { createServer } from "node:http";
import { env } from "cloudflare:workers";
import { httpServerHandler } from "cloudflare:node";
import { createApp } from "./app.js";

/**
 * Secrets aren't in wrangler.jsonc, so `Env` has no DATABASE_URL member yet.
 * Once `wrangler types` is wired up (Phase 3), this cast disappears.
 */
type Secrets = { DATABASE_URL?: string };

const PORT = 8080;

const app = createApp({ databaseUrl: (env as Secrets).DATABASE_URL ?? "" });
const server = createServer(app);
server.listen(PORT);

export default httpServerHandler({ port: PORT });
