/**
 * One key builder for the list and its invalidation, so a cancel can never
 * invalidate a key the query does not use.
 */
export const bookingKeys = {
  all: ["bookings"] as const,
  list: (page: number, pageSize: number) => ["bookings", page, pageSize] as const,
};
