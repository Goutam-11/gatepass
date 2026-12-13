import { Router } from "express";
import { authenticate, currentActor, requireRole } from "../auth/guard.js";
import type { Clock } from "../lib/clock.js";
import { PUBLIC_CACHE_CONTROL, privateNoStore } from "../lib/httpCache.js";
import { createEventService } from "./service.js";
import type { EventRepository } from "./types.js";

export type EventRouterDeps = { events: EventRepository; secret: string; clock: Clock };

/**
 * The HTTP shell only: every rule lives in the service, so the same behaviour
 * is reachable from a test that never opens a socket. Express 5 forwards a
 * rejected async handler to the error middleware, which is where DomainError
 * becomes the `{ error: { code, message, fields? } }` envelope.
 */
export function registerEventRouter({ events, secret, clock }: EventRouterDeps): Router {
  const router = Router();
  const service = createEventService({ events, clock });
  const authenticated = authenticate(secret);

  // Public: the catalog is readable without a session. The directive is set
  // only after the read succeeds, so an error is never marked as a page.
  router.get("/", async (req, res) => {
    const page = await service.list(req.query);
    res.set("Cache-Control", PUBLIC_CACHE_CONTROL).json(page);
  });

  router.get("/search", async (req, res) => {
    const page = await service.search(req.query);
    res.set("Cache-Control", PUBLIC_CACHE_CONTROL).json(page);
  });

  // Organizer console: all of the caller's events, past ones included.
  router.get("/mine", privateNoStore, authenticated, async (req, res) => {
    res.json(await service.mine(currentActor(req), req.query));
  });

  // One event, by id. Registered after /search and /mine: Express matches in
  // registration order, so the literal paths keep winning over the parameter.
  router.get("/:id", async (req, res) => {
    const event = await service.get(req.params.id);
    res.set("Cache-Control", PUBLIC_CACHE_CONTROL).json(event);
  });

  // Publishing is the only role-gated action: a USER cannot become an organizer by asking.
  router.post("/", privateNoStore, authenticated, requireRole("ORGANIZER", "ADMIN"), async (req, res) => {
    res.status(201).json(await service.create(currentActor(req), req.body));
  });

  router.put("/:id", privateNoStore, authenticated, async (req, res) => {
    res.json(await service.update(currentActor(req), req.params.id, req.body));
  });

  router.delete("/:id", privateNoStore, authenticated, async (req, res) => {
    await service.remove(currentActor(req), req.params.id);
    res.status(204).end();
  });

  router.post("/:id/add-seats", privateNoStore, authenticated, async (req, res) => {
    res.json(await service.addSeats(currentActor(req), req.params.id, req.body));
  });

  return router;
}
