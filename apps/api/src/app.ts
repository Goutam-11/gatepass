import express, {
  type Express,
  type NextFunction,
  type Request,
  type Response,
} from "express";
import { createUserRepository } from "./auth/repository.js";
import { registerAuthRouter } from "./auth/routes.js";
import type { UserRepository } from "./auth/types.js";
import { createPrisma, type PrismaHandle } from "./db/client.js";
import { isDomainError } from "./lib/errors.js";
import type { RateLimiter } from "./lib/rateLimit.js";
import { healthRouter } from "./routes/health.js";

export type AppConfig = {
  /** Postgres connection string. Empty means "not configured yet" rather than a crash. */
  databaseUrl: string;
  /** HS256 signing secret for access tokens. */
  jwtSecret?: string;
  /** Test seam; production builds the repository from Prisma. */
  users?: UserRepository;
  /** Auth rate limiters. The Worker always passes the Cloudflare adapters. */
  limiters?: { register: RateLimiter; login: RateLimiter };
};

/**
 * Builds the HTTP application with zero platform imports, so the same instance
 * can be served by a Cloudflare Worker, a plain Node process, or a Vercel
 * function. Nothing here may import `cloudflare:*`, `node:fs`, or similar.
 */
export function createApp(config: AppConfig): Express {
  const prisma: PrismaHandle | null =
    config.databaseUrl.length > 0 ? createPrisma(config.databaseUrl) : null;

  const users = config.users ?? (prisma === null ? null : createUserRepository(prisma));
  const jwtSecret = config.jwtSecret ?? "";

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
        ...(config.limiters === undefined ? {} : { limiters: config.limiters }),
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
      res.status(error.status).json({
        error: {
          code: error.code,
          message: error.message,
          ...(error.fields === undefined ? {} : { fields: error.fields }),
        },
      });
      return;
    }

    // Never echo an unexpected error's text: driver errors can embed the
    // connection string, and this endpoint is public. The detail goes to the
    // Worker log (visible to the account) instead of the response.
    const detail = error instanceof Error ? `${error.name}: ${error.message}` : String(error);
    console.error(`unhandled error on ${req.method} ${req.path} -> ${detail}`);

    res.status(500).json({
      error: { code: "INTERNAL_ERROR", message: "Something went wrong. Try again." },
    });
  });

  return app;
}
