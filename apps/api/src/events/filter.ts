import type { Prisma } from "../generated/prisma/client.js";
import type { EventQuery } from "./types.js";

/**
 * The one place a filter becomes a query. Everything here is data, not SQL
 * strings: `mode: "insensitive"` is Prisma's way of saying ILIKE, and keeping
 * q as the only OR means it broadens exactly one dimension while every other
 * filter narrows the same set.
 */
export function buildEventWhere({
  filter,
  upcomingAfter,
  organizerId,
}: EventQuery): Prisma.EventWhereInput {
  const conditions: Prisma.EventWhereInput[] = [];

  // D18: the public endpoints are upcoming-only, and this rides alongside every
  // filter instead of being something a filter could replace.
  if (upcomingAfter !== undefined) {
    conditions.push({ startsAt: { gt: upcomingAfter } });
  }

  // The organizer console is deliberately allowed to see its past events.
  if (organizerId !== undefined) {
    conditions.push({ organizerId });
  }

  if (filter.q !== undefined) {
    conditions.push({
      OR: [containsOne("name", filter.q), containsOne("venue", filter.q)],
    });
  }

  if (filter.venue !== undefined) {
    conditions.push(containsOne("venue", filter.venue));
  }

  // D33: `equals` with an insensitive mode is `city ILIKE 'Jaipur'` with no
  // wildcards — case-insensitive, but exactly the city, not a fragment of it.
  if (filter.city !== undefined) {
    conditions.push({ city: { equals: filter.city, mode: "insensitive" } });
  }

  if (filter.category !== undefined) {
    conditions.push({ category: filter.category });
  }

  const startsAt = range(filter.from, filter.to);
  if (startsAt !== undefined) {
    conditions.push({ startsAt });
  }

  const pricePaise = range(filter.minPrice, filter.maxPrice);
  if (pricePaise !== undefined) {
    conditions.push({ pricePaise });
  }

  return conditions.length === 0 ? {} : { AND: conditions };
}

/**
 * `contains` is `ILIKE '%' || $1 || '%'`, so % and _ in user text would be
 * treated as patterns. Postgres LIKE defaults to a backslash escape, so
 * escaping the backslash first and then the two wildcards makes the value
 * literal — without leaving Prisma's typed query builder.
 */
function escapeLike(value: string): string {
  return value.replace(/[\\%_]/g, (character) => `\\${character}`);
}

function containsOne(field: "name" | "venue", value: string): Prisma.EventWhereInput {
  return { [field]: { contains: escapeLike(value), mode: "insensitive" } };
}

function range<T extends Date | number>(
  lower: T | undefined,
  upper: T | undefined,
): { gte?: T; lte?: T } | undefined {
  if (lower === undefined && upper === undefined) {
    return undefined;
  }

  return {
    ...(lower === undefined ? {} : { gte: lower }),
    ...(upper === undefined ? {} : { lte: upper }),
  };
}
