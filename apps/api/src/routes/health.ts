import { Router } from "express";
import type { PrismaHandle } from "../db/client.js";

export function healthRouter(prisma: PrismaHandle | null): Router {
  const router = Router();

  router.get("/health", async (_req, res) => {
    if (prisma === null) {
      res.status(503).json({ ok: false, db: "unconfigured" });
      return;
    }

    try {
      await prisma.$queryRaw`SELECT 1 AS ok`;
      res.json({ ok: true, db: "ok" });
    } catch {
      res.status(503).json({ ok: false, db: "unreachable" });
    }
  });

  return router;
}
