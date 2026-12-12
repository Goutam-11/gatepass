import { Router } from "express";

export type BookingRouterDeps = {
  bookings: import("./types.js").BookingRepository;
  secret: string;
  clock: import("../lib/clock.js").Clock;
};

export function registerBookingRouter(deps: BookingRouterDeps): Router {
  void deps;
  // Mounted empty: the routes are the behaviour under test.
  return Router();
}
