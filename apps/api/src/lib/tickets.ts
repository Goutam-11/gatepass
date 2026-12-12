/**
 * A single request may not drain an event: without this cap one user can take
 * every remaining seat in one call, which is a booking-policy question rather
 * than a database one.
 *
 * The rule is applied by `bookings/validation.ts` (`assertBookRequest`) and
 * enforced with availability inside the booking statement. There is deliberately
 * no second in-process implementation: a helper nothing imports had its own
 * suite and no caller, which is the worst of both.
 */
export const MAX_TICKETS_PER_BOOKING = 10;
