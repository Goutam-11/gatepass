import { Router } from "express";
import { authenticate, currentActor, requireRole } from "../auth/guard.js";
import type { Clock } from "../lib/clock.js";
import {
  privateNoStore,
  resolveHttpCache,
  sendPublicJson,
  type HttpCache,
} from "../lib/httpCache.js";
import { createEventService } from "./service.js";
import type { EventRepository } from "./types.js";

export type EventRouterDeps = {
  events: EventRepository;
  secret: string;
  clock: Clock;
  /** Test seam; production resolves `caches.default` instead. */
  cache?: HttpCache;
};

/**
 * The HTTP shell only: every rule lives in the service, so the same behaviour
 * is reachable from a test that never opens a socket. Express 5 forwards a
 * rejected async handler to the error middleware, which is where DomainError
 * becomes the `{ error: { code, message, fields? } }` envelope.
 */
export function registerEventRouter({ events, secret, clock, cache }: EventRouterDeps): Router {
  const router = Router();
  const service = createEventService({ events, clock });
  const authenticated = authenticate(secret);
  // Resolved once, at mount time: in node this is null and every read runs
  // uncached, which is what lets the suite run without a Cache API.
  const store = resolveHttpCache(cache);

  // Public: the catalog is readable without a session, and a page may be up to
  // half a minute old. `sendPublicJson` is the one place that reads and writes
  // the Worker's cache, so no route can forget the Authorization rule.
  router.get("/", async (req, res) => {
    await sendPublicJson(req, res, store, () => service.list(req.query));
  });

  router.get("/search", async (req, res) => {
    await sendPublicJson(req, res, store, () => service.search(req.query));
  });

  // Organizer console: all of the caller's events, past ones included.
  router.get("/mine", privateNoStore, authenticated, async (req, res) => {
    res.json(await service.mine(currentActor(req), req.query));
  });

  // One event, by id. Registered after /search and /mine: Express matches in
  // registration order, so the literal paths keep winning over the parameter.
  router.get("/:id", async (req, res) => {
    await sendPublicJson(req, res, store, () => service.get(req.params.id));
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
