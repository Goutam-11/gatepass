import express, {
  type Express,
  type NextFunction,
  type Request,
  type Response,
} from "express";
import { createUserRepository } from "./auth/repository.js";
import { registerAuthRouter } from "./auth/routes.js";
import type { AuthLimiters, UserRepository } from "./auth/types.js";
import { createPrisma, type PrismaHandle } from "./db/client.js";
import { createEventRepository } from "./events/repository.js";
import { registerEventRouter } from "./events/routes.js";
import type { EventRepository } from "./events/types.js";
import { systemClock, type Clock } from "./lib/clock.js";
import { isDomainError } from "./lib/errors.js";
import { createPostgresRateLimiter } from "./lib/postgresRateLimiter.js";
import { createWindowCounter } from "./lib/rateLimitCounter.js";
import { healthRouter } from "./routes/health.js";

/** D29 budgets, per client and per route. */
const REGISTER_LIMIT = 5;
const LOGIN_LIMIT = 10;
const LIMIT_WINDOW_SECONDS = 60;

export type AppConfig = {
  /** Postgres connection string. Empty means "not configured yet" rather than a crash. */
  databaseUrl: string;
  /** HS256 signing secret for access tokens. */
  jwtSecret?: string;
  /** Test seam; production builds the repository from Prisma. */
  users?: UserRepository;
  /** Test seam; production builds the Postgres-backed limiters from Prisma. */
  limiters?: AuthLimiters;
  /** Test seam; production builds the event repository from Prisma. */
  events?: EventRepository;
  /** Test seam; production uses the system clock. */
  clock?: Clock;
};

/**
 * Builds the HTTP application with zero platform imports, so the same instance
 * can be served by a Cloudflare Worker, a plain Node process, or a Vercel
 * function. Nothing here may import `cloudflare:*`, `node:fs`, or similar.
 */
/**
 * Enforced in Postgres: the native Cloudflare binding was measured to allow
 * every request on this deployment, including 60 in parallel against a limit
 * of 5. See decisions/phase-4b-rate-limiting.md.
 */
function buildLimiters(prisma: PrismaHandle): AuthLimiters {
  const counter = createWindowCounter(prisma);

  return {
    register: createPostgresRateLimiter({
      counter,
      limit: REGISTER_LIMIT,
      windowSeconds: LIMIT_WINDOW_SECONDS,
      scope: "register",
    }),
    login: createPostgresRateLimiter({
      counter,
      limit: LOGIN_LIMIT,
      windowSeconds: LIMIT_WINDOW_SECONDS,
      scope: "login",
    }),
  };
}

export function createApp(config: AppConfig): Express {
  const prisma: PrismaHandle | null =
    config.databaseUrl.length > 0 ? createPrisma(config.databaseUrl) : null;

  const users = config.users ?? (prisma === null ? null : createUserRepository(prisma));
  const events = config.events ?? (prisma === null ? null : createEventRepository(prisma));
  const clock = config.clock ?? systemClock;
  const jwtSecret = config.jwtSecret ?? "";
  const limiters = config.limiters ?? (prisma === null ? undefined : buildLimiters(prisma));

  const app = express();
  app.disable("x-powered-by");
  app.use(express.json({ limit: "256kb" }));

  app.use("/api", healthRouter(prisma));
  if (users !== null && jwtSecret.length > 0) {
    app.use(
      "/api/auth",
      registerAuthRouter({
        users,
        secret: jwtSecret,
        ...(limiters === undefined ? {} : { limiters }),
      }),
    );
  }

  if (events !== null && jwtSecret.length > 0) {
    app.use("/api/events", registerEventRouter({ events, secret: jwtSecret, clock }));
  }

  app.use((_req: Request, res: Response) => {
    res.status(404).json({
      error: { code: "NOT_FOUND", message: "No such route." },
    });
  });

  app.use((error: unknown, req: Request, res: Response, _next: NextFunction) => {
    if (isDomainError(error)) {
      const fields = error.fields === undefined ? {} : { fields: error.fields };
      respondWithError(res, error.status, error.code, error.message, fields);
      return;
    }

    // body-parser attaches a 4xx status to its own failures (malformed JSON,
    // oversized body). Those are the client's problem, so they keep their status
    // and a fixed message — never the parser's text, which quotes the body.
    if (isRequestError(error)) {
      respondWithError(
        res,
        error.status,
        "VALIDATION",
        error.status === 413 ? "The request body is too large." : "The request body could not be read.",
      );
      return;
    }

    // Never echo an unexpected error's text: driver errors can embed the
    // connection string, and this endpoint is public. The detail goes to the
    // Worker log (visible to the account) instead of the response.
    const detail = error instanceof Error ? `${error.name}: ${error.message}` : String(error);
    console.error(`unhandled error on ${req.method} ${req.path} -> ${detail}`);

    respondWithError(res, 500, "INTERNAL_ERROR", "Something went wrong. Try again.");
  });

  return app;
}

/** One envelope for every failure, so a new branch cannot invent a different shape. */
function respondWithError(
  res: Response,
  status: number,
  code: string,
  message: string,
  extra: Record<string, unknown> = {},
): void {
  res.status(status).json({ error: { code, message, ...extra } });
}

/**
 * Only body-parser's own failures are the caller's fault. A 4xx status is not
 * enough evidence on its own: a driver or an upstream HTTP client can attach
 * one, and reporting it as a body error would both mislead the caller and skip
 * the log line the 500 path writes. `type` is body-parser's marker.
 */
const BODY_PARSER_TYPES = new Set([
  "entity.parse.failed",
  "entity.too.large",
  "entity.verify.failed",
  "encoding.unsupported",
  "charset.unsupported",
  "request.aborted",
  "request.size.invalid",
  "parameters.too.many",
]);

function isRequestError(error: unknown): error is { status: number } {
  if (typeof error !== "object" || error === null) {
    return false;
  }

  const { status, type } = error as { status?: unknown; type?: unknown };

  return (
    typeof status === "number" &&
    status >= 400 &&
    status < 500 &&
    typeof type === "string" &&
    BODY_PARSER_TYPES.has(type)
  );
}
