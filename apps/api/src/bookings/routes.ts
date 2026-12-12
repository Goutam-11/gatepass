import { Router, type RequestHandler } from "express";
import { authenticate, currentActor } from "../auth/guard.js";
import type { Clock } from "../lib/clock.js";
import { currentUser } from "../auth/guard.js";
import { rateLimit, type RateLimiter } from "../lib/rateLimit.js";
import { createBookingService } from "./service.js";
import type { BookingLimiters, BookingRepository } from "./types.js";

export type BookingRouterDeps = {
  bookings: BookingRepository;
  secret: string;
  clock: Clock;
  limiters?: BookingLimiters;
};

const BOOK_LIMIT_MESSAGE = "Too many booking attempts. Try again in a minute.";

/**
 * Booking lives under two prefixes because the brief does: the act is an event
 * sub-resource (`POST /api/events/:id/book`), while a booking's own life is at
 * `/api/bookings/*`. Mounting once at `/api` keeps them in one router instead of
 * teaching the events module about bookings.
 */
export function registerBookingRouter({
  bookings,
  secret,
  clock,
  limiters,
}: BookingRouterDeps): Router {
  const router = Router();
  const service = createBookingService({ bookings, clock });
  const authenticated = authenticate(secret);

  router.post(
    "/events/:id/book",
    authenticated,
    ...bookGuards(limiters?.book),
    async (req, res) => {
      res.status(201).json(await service.book(currentActor(req), req.params.id, req.body));
    },
  );

  router.post("/bookings/:id/cancel", authenticated, async (req, res) => {
    res.json(await service.cancel(currentActor(req), req.params.id));
  });

  router.get("/bookings/me", authenticated, async (req, res) => {
    res.json(await service.mine(currentActor(req), req.query));
  });

  return router;
}

/**
 * The budget belongs to the person, not the address: a shared office NAT would
 * otherwise let one user exhaust everyone's attempts. Mounted after the token
 * check so anonymous traffic never spends a user's budget, and before the
 * handler so a refused attempt costs no database work — every attempt inside the
 * budget is charged, valid or not, which is what a limiter is for.
 */
function bookGuards(limiter: RateLimiter | undefined): RequestHandler[] {
  if (limiter === undefined) {
    return [];
  }

  return [
    rateLimit({
      limiter,
      keyOf: (req) => currentUser(req).id,
      message: BOOK_LIMIT_MESSAGE,
    }),
  ];
}
