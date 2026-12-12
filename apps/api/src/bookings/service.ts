import type { BookingService, BookingServiceDeps } from "./types.js";

export function createBookingService(deps: BookingServiceDeps): BookingService {
  void deps;
  throw new Error("not implemented");
}
