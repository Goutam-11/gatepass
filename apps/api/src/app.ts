import express, {
  type Express,
  type RequestHandler,
  type NextFunction,
  type Request,
  type Response,
} from "express";
import { createUserRepository } from "./auth/repository.js";
import { registerAuthRouter } from "./auth/routes.js";
import type { AuthLimiters, UserRepository } from "./auth/types.js";
import { createPrisma, type PrismaHandle } from "./db/client.js";
import { createBookingRepository } from "./bookings/repository.js";
import { registerBookingRouter } from "./bookings/routes.js";
import type { BookingLimiters, BookingRepository } from "./bookings/types.js";
import { createEventRepository } from "./events/repository.js";
import { registerEventRouter } from "./events/routes.js";
import type { EventRepository } from "./events/types.js";
import { geoRouter } from "./geo/routes.js";
import { systemClock, type Clock } from "./lib/clock.js";
import { isDomainError } from "./lib/errors.js";
import { createRequestLogger } from "./lib/requestLog.js";
import { isBodyParserError } from "./lib/httpErrors.js";
import { createPostgresRateLimiter } from "./lib/postgresRateLimiter.js";
import type { WindowCounter } from "./lib/postgresRateLimiter.js";
import { createWindowCounter } from "./lib/rateLimitCounter.js";
import { healthRouter } from "./routes/health.js";

/** D29 budgets, per client and per route. */
const REGISTER_LIMIT = 5;
const LOGIN_LIMIT = 10;
const BOOK_LIMIT = 20;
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
  /** Test seam; production builds the booking limiter from Prisma. */
  bookingLimiters?: BookingLimiters;
  /** Test seam; production builds the event repository from Prisma. */
  events?: EventRepository;
  /** Test seam; production builds the booking repository from Prisma. */
  bookings?: BookingRepository;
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
function buildLimiters(counter: WindowCounter): AuthLimiters {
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

function buildBookingLimiters(counter: WindowCounter): BookingLimiters {
  return {
    book: createPostgresRateLimiter({
      counter,
      limit: BOOK_LIMIT,
      windowSeconds: LIMIT_WINDOW_SECONDS,
      scope: "book",
    }),
  };
}


/**
 * Mounts a router and leaves its mount path on the request.
 *
 * Express restores `baseUrl` as an error unwinds out of a router, so by the time
 * the response is written the mount prefix is gone — and a 4xx/5xx is exactly the
 * line worth having. The request log reads this instead (see `lib/requestLog.ts`).
 */
function mountRouter(app: Express, path: string, handler: RequestHandler): void {
  app.use(path, (req, _res, next) => {
    req.mountPath = path;
    next();
  }, handler);
}

export function createApp(config: AppConfig): Express {
  const prisma: PrismaHandle | null =
    config.databaseUrl.length > 0 ? createPrisma(config.databaseUrl) : null;

  const users = config.users ?? (prisma === null ? null : createUserRepository(prisma));
  const events = config.events ?? (prisma === null ? null : createEventRepository(prisma));
  const bookings = config.bookings ?? (prisma === null ? null : createBookingRepository(prisma));
  const clock = config.clock ?? systemClock;
  const jwtSecret = config.jwtSecret ?? "";
  // One counter adapter serves every scope: it is stateless, so the three
  // limiters share it rather than each building its own.
  const counter = prisma === null ? null : createWindowCounter(prisma);
  const limiters =
    config.limiters ?? (counter === null ? undefined : buildLimiters(counter));
  const bookingLimiters =
    config.bookingLimiters ?? (counter === null ? undefined : buildBookingLimiters(counter));

  const app = express();
  app.disable("x-powered-by");
  // Before the body parser: a rejected body is still a request, and the one
  // request a month that fails there is exactly the one you want a line for.
  app.use(createRequestLogger());
  app.use(express.json({ limit: "256kb" }));

  mountRouter(app, "/api", healthRouter(prisma));
  // D33: public, header-only, and registered without any dependency so it keeps
  // answering when the database or the signing secret is missing.
  mountRouter(app, "/api", geoRouter());
  if (users !== null && jwtSecret.length > 0) {
    mountRouter(app, "/api/auth", registerAuthRouter({
        users,
        secret: jwtSecret,
        ...(limiters === undefined ? {} : { limiters }),
      }));
  }

  if (events !== null && jwtSecret.length > 0) {
    mountRouter(app, "/api/events", registerEventRouter({ events, secret: jwtSecret, clock }));
  }

  if (bookings !== null && jwtSecret.length > 0) {
    mountRouter(app, "/api", registerBookingRouter({
        bookings,
        secret: jwtSecret,
        clock,
        ...(bookingLimiters === undefined ? {} : { limiters: bookingLimiters }),
      }),
    );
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
    if (isBodyParserError(error)) {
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
    console.error(`unhandled error on ${req.method} ${req.path} -> ${detail}${describeCode(error)}`);

    respondWithError(res, 500, "INTERNAL_ERROR", "Something went wrong. Try again.");
  });

  return app;
}

/**
 * Driver failures are matched on their code structurally, so the log must name
 * that code — three times now the code production raised was not the documented
 * one, and guessing costs a deploy each time.
 */
function describeCode(error: unknown): string {
  if (typeof error !== "object" || error === null) {
    return "";
  }

  const { code, meta } = error as { code?: unknown; meta?: unknown };
  if (code === undefined) {
    return "";
  }

  return ` [code=${String(code)}]${meta === undefined ? "" : ` [meta=${JSON.stringify(meta)}]`}`;
}

/** One envelope for every failure, so a new branch cannot invent a different shape. */
function respondWithError(
  res: Response,
  status: number,
  code: string,
  message: string,
  extra: Record<string, unknown> = {},
): void {
  // The logger reads this off `res.locals`; the response body is the client's.
  res.locals.errorCode = code;
  res.status(status).json({ error: { code, message, ...extra } });
}


