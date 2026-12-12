import type { NextFunction, Request, RequestHandler, Response } from "express";
import type { Actor } from "../lib/actor.js";
import { DomainError } from "../lib/errors.js";
import { verifyAccessToken, type AccessTokenClaims, type Role } from "../lib/tokens.js";

const BEARER_PREFIX = "Bearer ";
const SESSION_INVALID = "Your session is not valid. Sign in again.";

export function authenticate(secret: string): RequestHandler {
  return async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    const claims = await bearerClaims(req.headers.authorization, secret);
    if (claims === null) {
      rejectUnauthenticated(res);
      return;
    }

    req.user = { id: claims.sub, role: claims.role, email: claims.email };
    next();
  };
}

/** For handlers mounted behind `authenticate`: the user is guaranteed, the type is not. */
export function currentUser(req: Request): NonNullable<Request["user"]> {
  const user = req.user;
  if (user === undefined) {
    throw new DomainError("NOT_AUTHENTICATED", SESSION_INVALID, 401);
  }

  return user;
}

/** The identity a domain service is allowed to trust: never the request body. */
export function currentActor(req: Request): Actor {
  const user = currentUser(req);
  return { id: user.id, role: user.role };
}

export function requireRole(...roles: Role[]): RequestHandler {
  return (req: Request, res: Response, next: NextFunction): void => {
    if (req.user === undefined) {
      rejectUnauthenticated(res);
      return;
    }

    if (!roles.includes(req.user.role)) {
      reject(res, 403, "FORBIDDEN", "You do not have access to this resource.");
      return;
    }

    next();
  };
}

async function bearerClaims(
  header: string | undefined,
  secret: string,
): Promise<AccessTokenClaims | null> {
  if (header === undefined || !header.startsWith(BEARER_PREFIX)) {
    return null;
  }

  const token = header.slice(BEARER_PREFIX.length).trim();
  if (token.length === 0) {
    return null;
  }

  try {
    return await verifyAccessToken(token, secret);
  } catch {
    return null;
  }
}

function rejectUnauthenticated(res: Response): void {
  reject(res, 401, "NOT_AUTHENTICATED", SESSION_INVALID);
}

function reject(
  res: Response,
  status: number,
  code: "NOT_AUTHENTICATED" | "FORBIDDEN",
  message: string,
): void {
  res.status(status).json({ error: { code, message } });
}
