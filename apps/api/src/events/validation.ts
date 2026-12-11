import type { EventDraft, EventFilter, EventPatch, PageRequest } from "./types.js";

export type ParsedEventQuery = { filter: EventFilter; page: PageRequest };

export function assertEventCreate(raw: unknown, now: Date): EventDraft {
  void raw;
  void now;
  throw new Error("not implemented");
}

export function assertEventUpdate(raw: unknown, now: Date): EventPatch {
  void raw;
  void now;
  throw new Error("not implemented");
}

export function parseEventQuery(raw: unknown): ParsedEventQuery {
  void raw;
  throw new Error("not implemented");
}
