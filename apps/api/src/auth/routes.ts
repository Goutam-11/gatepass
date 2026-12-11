import { Router, type Request } from "express";
import { DomainError } from "../lib/errors.js";
import { authenticate } from "./guard.js";
import { createAuthService } from "./service.js";
import type { AuthServiceDeps, RegisterInput } from "./types.js";

export function registerAuthRouter(deps: AuthServiceDeps): Router {
  const router = Router();
  const auth = createAuthService(deps);

  router.post("/register", async (req, res) => {
    const result = await auth.register(credentialsOf(req));
    res.status(201).json(result);
  });

  router.post("/login", async (req, res) => {
    res.json(await auth.login(credentialsOf(req)));
  });

  router.post("/become-organizer", authenticate(deps.secret), async (req, res) => {
    res.json(await auth.becomeOrganizer(callerId(req)));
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

function callerId(req: Request): string {
  if (req.user === undefined) {
    throw new DomainError("NOT_AUTHENTICATED", "Your session is not valid. Sign in again.", 401);
  }

  return req.user.id;
}
