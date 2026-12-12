/**
 * D33: the city is data. An event belongs to exactly one city, and that city is
 * a column the public list can filter on — not a decoration derived at render
 * time on the client, which would let the dashboard offer a city the API cannot
 * serve.
 */

/** `events.city` is `VARCHAR(80)`; a longer value would be refused by Postgres. */
export const MAX_CITY_LENGTH = 80;

/**
 * The city is the venue's last comma-separated segment, trimmed:
 *
 *     'Jawahar Kala Kendra, Jaipur'  ->  'Jaipur'
 *     'Pune Convention Centre'       ->  'Pune Convention Centre'
 *
 * A trailing segment that is empty after trimming falls back to the whole
 * venue, so the rule never produces an empty city for a valid venue — the
 * column is NOT NULL and a create must not fail on text the caller was allowed
 * to send.
 *
 * The result is clamped to the column's width. A venue may be up to 200
 * characters and its last segment can be longer than a city name; a derived
 * value that no caller typed must not turn a legal create into a 500.
 */
export function deriveCity(venue: string): string {
  const segment = venue.split(",").at(-1)?.trim() ?? "";
  const city = segment.length > 0 ? segment : venue.trim();

  return city.slice(0, MAX_CITY_LENGTH);
}
