import { createServer } from "node:http";
import { env } from "cloudflare:workers";
import { handleAsNodeRequest } from "cloudflare:node";
import { createApp } from "./app.js";
import { visitorHeaders } from "./geo/visitorHeaders.js";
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
