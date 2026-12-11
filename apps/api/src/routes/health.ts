import { Router } from "express";
import type { PrismaHandle } from "../db/client.js";

const MAX_PROBE_QUERIES = 5;

export function healthRouter(prisma: PrismaHandle | null): Router {
  const router = Router();

  router.get("/health", async (req, res) => {
    const started = Date.now();

    if (prisma === null) {
      res.status(503).json({ ok: false, db: "unconfigured" });
      return;
    }

    // `?queries=n` runs the probe n times so a single response separates
    // first-query cost (connection, compute wake, compiler init) from the
    // steady-state cost of a warm path.
    const requested = Number.parseInt(String(req.query.queries ?? "1"), 10);
    const repeats = Number.isFinite(requested)
      ? Math.min(Math.max(requested, 1), MAX_PROBE_QUERIES)
      : 1;

    const steps: number[] = [];
    try {
      for (let index = 0; index < repeats; index += 1) {
        const stepStarted = Date.now();
        await prisma.$queryRaw`SELECT 1 AS ok`;
        steps.push(Date.now() - stepStarted);
      }
    } catch {
      res.status(503).json({ ok: false, db: "unreachable", steps });
      return;
    }

    const colo = (req as { cloudflare?: { cf?: { colo?: string } } }).cloudflare?.cf?.colo;

    res.json({
      ok: true,
      db: "ok",
      ms: Date.now() - started,
      queries: repeats,
      steps,
      ...(colo === undefined ? {} : { colo }),
    });
  });

  return router;
}
