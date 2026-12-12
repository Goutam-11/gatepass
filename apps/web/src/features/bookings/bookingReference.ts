/**
 * The booking's own short reference. `eventCode` belongs to the event and is
 * shared by every booker of it; the only identifier a booking actually owns is
 * its UUID, so the panel derives a short, deterministic read of that id rather
 * than inventing a code the server does not store. Not a secret, not a lookup
 * key — a label a person can quote.
 */
export function bookingReference(bookingId: string): string {
  const hex = bookingId.replace(/[^0-9a-f]/gi, "").slice(0, 8).toUpperCase();
  return `#${hex}`;
}
