import { Router, type Request, type RequestHandler } from "express";
import { clientIpOf, rateLimit, type RateLimiter } from "../lib/rateLimit.js";
import { authenticate, currentUser } from "./guard.js";
import { createAuthService } from "./service.js";
import type { AuthServiceDeps, RegisterInput } from "./types.js";

export type AuthLimiters = { register: RateLimiter; login: RateLimiter };

export type AuthRouterDeps = AuthServiceDeps & { limiters?: AuthLimiters };

export function registerAuthRouter(deps: AuthRouterDeps): Router {
  const router = Router();
  const auth = createAuthService(deps);

  router.post(
    "/register",
    ...guards(deps.limiters?.register, "Too many registration attempts. Try again in a minute."),
    async (req, res) => {
      const result = await auth.register(credentialsOf(req));
      res.status(201).json(result);
    },
  );

  router.post(
    "/login",
    ...guards(deps.limiters?.login, "Too many login attempts. Try again in a minute."),
    async (req, res) => {
      res.json(await auth.login(credentialsOf(req)));
    },
  );

  router.post("/become-organizer", authenticate(deps.secret), async (req, res) => {
    res.json(await auth.becomeOrganizer(currentUser(req).id));
  });

  return router;
}

/** The body is untrusted, so extract it as unknown and let the service validate. */
function credentialsOf(req: Request): RegisterInput {
  const body: unknown = req.body;
  if (typeof body !== "object" || body === null) {
    return { email: undefined, password: undefined };
  }

  const { email, password } = body as Record<string, unknown>;

  return { email, password };
}

/** Without a configured limiter the route stays open, which is what local runs want. */
function guards(limiter: RateLimiter | undefined, message: string): RequestHandler[] {
  if (limiter === undefined) {
    return [];
  }

  return [rateLimit({ limiter, keyOf: clientIpOf, message })];
}
