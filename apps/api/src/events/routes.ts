import { Router } from "express";
import { authenticate, currentActor, requireRole } from "../auth/guard.js";
import type { Clock } from "../lib/clock.js";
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

  // Public: the catalog is readable without a session.
  router.get("/", async (req, res) => {
    res.json(await service.list(req.query));
  });

  router.get("/search", async (req, res) => {
    res.json(await service.search(req.query));
  });

  // Organizer console: all of the caller's events, past ones included.
  router.get("/mine", authenticated, async (req, res) => {
    res.json(await service.mine(currentActor(req), req.query));
  });

  // One event, by id. Registered after /search and /mine: Express matches in
  // registration order, so the literal paths keep winning over the parameter.
  router.get("/:id", async (req, res) => {
    res.json(await service.get(req.params.id));
  });

  // Publishing is the only role-gated action: a USER cannot become an organizer by asking.
  router.post("/", authenticated, requireRole("ORGANIZER", "ADMIN"), async (req, res) => {
    res.status(201).json(await service.create(currentActor(req), req.body));
  });

  router.put("/:id", authenticated, async (req, res) => {
    res.json(await service.update(currentActor(req), req.params.id, req.body));
  });

  router.delete("/:id", authenticated, async (req, res) => {
    await service.remove(currentActor(req), req.params.id);
    res.status(204).end();
  });

  router.post("/:id/add-seats", authenticated, async (req, res) => {
    res.json(await service.addSeats(currentActor(req), req.params.id, req.body));
  });

  return router;
}
