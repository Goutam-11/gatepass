import { Router, type RequestHandler, type Response } from "express";
import { authenticate, currentActor, currentUser } from "../auth/guard.js";
import type { Clock } from "../lib/clock.js";
import { rateLimit, type RateLimiter } from "../lib/rateLimit.js";
import { createBookingService } from "./service.js";
import type {
  BookOutcome,
  BookingLimiters,
  BookingRepository,
  BookingService,
} from "./types.js";
import { isIdempotencyKey, parseIdempotencyKey } from "./validation.js";

export type BookingRouterDeps = {
  bookings: BookingRepository;
  secret: string;
  clock: Clock;
  limiters?: BookingLimiters;
};

const BOOK_LIMIT_MESSAGE = "Too many booking attempts. Try again in a minute.";
const IDEMPOTENCY_KEY_HEADER = "Idempotency-Key";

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
    ...bookGuards(limiters?.book, service),
    async (req, res) => {
      const key = parseIdempotencyKey(req.header(IDEMPOTENCY_KEY_HEADER));
      sendBooking(res, await service.book(currentActor(req), req.params.id, req.body, key));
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
 *
 * The one thing that runs ahead of the charge is the replay read, because a
 * retry that returns the booking it already made has not spent an attempt: the
 * point of an idempotency key is that the client can retry without paying for
 * it. A malformed key is deliberately not looked up here — it cannot be a
 * replay, so it falls through, is charged, and is refused by the handler exactly
 * like an invalid ticket count.
 */
function bookGuards(limiter: RateLimiter | undefined, service: BookingService): RequestHandler[] {
  const guards: RequestHandler[] = [replayGuard(service)];

  if (limiter !== undefined) {
    guards.push(
      rateLimit({
        limiter,
        keyOf: (req) => currentUser(req).id,
        message: BOOK_LIMIT_MESSAGE,
      }),
    );
  }

  return guards;
}

function replayGuard(service: BookingService): RequestHandler {
  return async (req, res, next) => {
    const raw = req.header(IDEMPOTENCY_KEY_HEADER);
    if (raw === undefined || !isIdempotencyKey(raw)) {
      next();
      return;
    }

    const existing = await service.replay(currentActor(req), raw);
    if (existing === null) {
      next();
      return;
    }

    sendBooking(res, { booking: existing, replay: true });
  };
}

/** One writer for the booking response, so a replay and a first booking cannot diverge. */
function sendBooking(res: Response, { booking, replay }: BookOutcome): void {
  if (replay) {
    res.set("Idempotent-Replay", "true");
  }
  res.status(201).json(booking);
}
