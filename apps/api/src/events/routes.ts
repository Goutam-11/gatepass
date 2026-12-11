import { Router } from "express";
import type { Clock } from "../lib/clock.js";
import type { EventRepository } from "./types.js";

export type EventRouterDeps = { events: EventRepository; secret: string; clock: Clock };

export function registerEventRouter(deps: EventRouterDeps): Router {
  void deps;
  // Mounted empty: the routes are the behaviour under test.
  return Router();
}
