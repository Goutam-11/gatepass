import type { PageRequest } from "../events/types.js";

/** Body of POST /api/events/:id/book. */
export function assertBookRequest(raw: unknown): number {
  void raw;
  throw new Error("not implemented");
}

/** Query of GET /api/bookings/me: pagination only, like the organizer console. */
export function parseBookingQuery(raw: unknown): PageRequest {
  void raw;
  throw new Error("not implemented");
}
