import type { Role } from "../lib/tokens.js";

declare global {
  namespace Express {
    interface Request {
      /** Set by the authenticate middleware from verified token claims. */
      user?: { id: string; role: Role; email: string };
      /**
       * The mount path the router was attached at, recorded by `mountRouter`.
       * Express restores `baseUrl` when an error unwinds out of a router, and
       * the request log needs the mount after that, so it keeps its own copy.
       */
      mountPath?: string;
    }
  }
}
