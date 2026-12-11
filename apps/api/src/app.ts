import express, {
  type Express,
  type NextFunction,
  type Request,
  type Response,
} from "express";
import type { UserRepository } from "./auth/types.js";
import { createPrisma, type PrismaHandle } from "./db/client.js";
import { healthRouter } from "./routes/health.js";

export type AppConfig = {
  /** Postgres connection string. Empty means "not configured yet" rather than a crash. */
  databaseUrl: string;
  /** HS256 signing secret for access tokens. */
  jwtSecret?: string;
  /** Test seam; production builds the repository from Prisma. */
  users?: UserRepository;
};

/**
 * Builds the HTTP application with zero platform imports, so the same instance
 * can be served by a Cloudflare Worker, a plain Node process, or a Vercel
 * function. Nothing here may import `cloudflare:*`, `node:fs`, or similar.
 */
export function createApp(config: AppConfig): Express {
  const prisma: PrismaHandle | null =
    config.databaseUrl.length > 0 ? createPrisma(config.databaseUrl) : null;

  const app = express();
  app.disable("x-powered-by");
  app.use(express.json({ limit: "256kb" }));

  app.use("/api", healthRouter(prisma));

  app.use((_req: Request, res: Response) => {
    res.status(404).json({
      error: { code: "NOT_FOUND", message: "No such route." },
    });
  });

  app.use((error: unknown, _req: Request, res: Response, _next: NextFunction) => {
    const message =
      error instanceof Error ? error.message : "Unexpected server error.";
    res.status(500).json({
      error: { code: "INTERNAL_ERROR", message },
    });
  });

  return app;
}
