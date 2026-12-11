import type { EventService, EventServiceDeps } from "./types.js";

export function createEventService(deps: EventServiceDeps): EventService {
  void deps;
  throw new Error("not implemented");
}
