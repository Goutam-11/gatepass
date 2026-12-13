import type { NextFunction, Request, Response } from "express";

/**
 * Cache directives for the two halves of the events API.
 *
 * The public catalogue is the same page for every reader, and the only thing
 * that changes under it is the seat count. Thirty seconds of that is accepted
 * deliberately: the booking form re-reads before it asks for seats and the
 * server enforces the truth in one statement, so a stale list can lose a click,
 * never oversell. `stale-while-revalidate` lets a shared cache answer instantly
 * while it refreshes, which is the difference between a page view costing two
 * Neon round trips and costing none.
 *
 * Everything scoped to the caller, or that changes the catalogue, must not be
 * stored by any cache: one organizer's console is not another's page.
 */
export const PUBLIC_CACHE_CONTROL = "public, s-maxage=30, stale-while-revalidate=60";
export const PRIVATE_CACHE_CONTROL = "private, no-store";

/**
 * Marks a route private before its guards run, so a 401 or a 403 is as
 * uncacheable as the success it never became. Placed ahead of `authenticate` in
 * the chain for exactly that reason.
 */
export function privateNoStore(_req: Request, res: Response, next: NextFunction): void {
  res.set("Cache-Control", PRIVATE_CACHE_CONTROL);
  next();
}
