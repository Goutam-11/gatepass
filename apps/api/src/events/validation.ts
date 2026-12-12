import type { Category } from "../generated/prisma/enums.js";
import { DomainError } from "../lib/errors.js";
import { normalizeEventCode } from "../lib/eventCode.js";
import { MAX_TICKETS_PER_BOOKING } from "../lib/tickets.js";
import { parsePageRequest } from "../lib/pagination.js";
import { deriveCity, MAX_CITY_LENGTH } from "./city.js";
import type { EventDraft, EventFilter, EventPatch, PageRequest } from "./types.js";

export type ParsedEventQuery = { filter: EventFilter; page: PageRequest };


const MAX_TEXT_LENGTH = 200;
const MAX_IMAGE_URL_LENGTH = 2048;

/**
 * Postgres stores paise and seat counts as `int4`. A number above this ceiling
 * is syntactically valid JSON and a perfectly safe JS integer, so only an
 * explicit bound keeps it from failing inside the database and surfacing as a
 * 500 on a public endpoint.
 */
const MAX_INT4 = 2_147_483_647;

/**
 * `bookings.total_paise` is INTEGER and one request may take ten tickets, so a
 * price above int4 max / 10 makes a legal purchase overflow inside Postgres —
 * a 500 on an event the API itself accepted. The ceiling is derived from the
 * schema rather than chosen.
 */
const MAX_PRICE_PAISE = Math.floor(MAX_INT4 / MAX_TICKETS_PER_BOOKING);

/**
 * One call may add at most ten thousand seats: enough for any real venue, and
 * small enough that the counter stays comfortably inside Postgres `int4` no
 * matter how the request is repeated.
 */
export const MAX_SEATS_PER_REQUEST = 10000;

const CATEGORIES = [
  "concert",
  "conference",
  "sports",
  "theatre",
  "other",
] as const satisfies readonly Category[];

/**
 * Create and update share one field vocabulary: the same name is rejected the
 * same way on both paths, so an organizer cannot smuggle a value past the
 * stricter endpoint.
 */
export function assertEventCreate(raw: unknown, now: Date): EventDraft {
  const body = asRecord(raw);
  const venue = requiredText(body.venue, "venue");

  return {
    code: normalizeEventCode(body.code),
    name: requiredText(body.name, "name"),
    venue,
    // D33: never demanded. A city the caller sends wins; otherwise the venue's
    // last segment supplies it, because `events.city` is NOT NULL.
    city: optionalCity(body.city) ?? deriveCity(venue),
    category: requiredCategory(body.category),
    startsAt: futureInstant(body.startsAt, now),
    pricePaise: requiredPaise(body.pricePaise, "pricePaise"),
    imageUrl: optionalImageUrl(body.imageUrl),
    seatsTotal: requiredSeatCount(body.seatsTotal),
  };
}

/** A PUT is PATCH-shaped: only the keys present are validated, then only those are written. */
export function assertEventUpdate(raw: unknown, now: Date): EventPatch {
  const body = asRecord(raw);

  if ("seatsTotal" in body) {
    throw invalid("seatsTotal", "cannot be changed here; use POST /api/events/:id/add-seats");
  }

  const patch: EventPatch = {};

  if ("code" in body) patch.code = normalizeEventCode(body.code);
  if ("name" in body) patch.name = requiredText(body.name, "name");
  if ("venue" in body) patch.venue = requiredText(body.venue, "venue");
  // A city the caller sends wins; a venue change without one keeps the city the
  // row already has until the patch path learns to re-derive it.
  const city = optionalCity(body.city);
  if (city !== undefined) {
    patch.city = city;
  } else if (patch.venue !== undefined) {
    // D33: moving the venue moves the city with it. A patch that changes the
    // venue and sends no city must not leave the row filed under the old one.
    patch.city = deriveCity(patch.venue);
  }
  if ("category" in body) patch.category = requiredCategory(body.category);
  if ("startsAt" in body) patch.startsAt = futureInstant(body.startsAt, now);
  if ("pricePaise" in body) patch.pricePaise = requiredPaise(body.pricePaise, "pricePaise");
  if ("imageUrl" in body) patch.imageUrl = optionalImageUrl(body.imageUrl);

  if (Object.keys(patch).length === 0) {
    throw new DomainError("VALIDATION", "No updatable fields were provided.", 400);
  }

  return patch;
}

/** Body of POST /api/events/:id/add-seats. */
export function assertSeatIncrease(raw: unknown): number {
  const { seats } = asRecord(raw);

  if (typeof seats !== "number" || !Number.isInteger(seats) || seats < 1) {
    throw invalid("seats", "must be a whole number of at least 1");
  }

  if (seats > MAX_SEATS_PER_REQUEST) {
    throw invalid("seats", `must be at most ${MAX_SEATS_PER_REQUEST}`);
  }

  return seats;
}

/** One parser for the list and the search: the list is simply the search with no filter. */
export function parseEventQuery(raw: unknown): ParsedEventQuery {
  const query = isRecord(raw) ? raw : {};

  return { filter: parseFilter(query), page: parsePageRequest(query) };
}

function parseFilter(query: Record<string, unknown>): EventFilter {
  const filter: EventFilter = {};

  const q = text(query.q);
  if (q !== undefined) filter.q = q;

  const venue = text(query.venue);
  if (venue !== undefined) filter.venue = venue;

  // D33: the city is its own dimension, exact rather than a fragment — "Jaipur"
  // is a city, "Jai" is a typo.
  const city = text(query.city);
  if (city !== undefined) filter.city = city;

  const category = text(query.category);
  if (category !== undefined) filter.category = requiredCategory(category);

  const from = optionalInstant(query.from, "from");
  if (from !== undefined) filter.from = from;

  const to = optionalInstant(query.to, "to");
  if (to !== undefined) filter.to = to;

  const minPrice = optionalPaise(query.minPrice, "minPrice");
  if (minPrice !== undefined) filter.minPrice = minPrice;

  const maxPrice = optionalPaise(query.maxPrice, "maxPrice");
  if (maxPrice !== undefined) filter.maxPrice = maxPrice;

  if (filter.from !== undefined && filter.to !== undefined && filter.from > filter.to) {
    throw invalid("to", "must be on or after from");
  }

  if (
    filter.minPrice !== undefined &&
    filter.maxPrice !== undefined &&
    filter.minPrice > filter.maxPrice
  ) {
    throw invalid("maxPrice", "must be greater than or equal to minPrice");
  }

  return filter;
}

function asRecord(raw: unknown): Record<string, unknown> {
  if (!isRecord(raw)) {
    throw new DomainError("VALIDATION", "A JSON object body is required.", 400);
  }

  return raw;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function requiredText(value: unknown, field: string): string {
  if (typeof value !== "string" || value.trim().length === 0) {
    throw invalid(field, "is required");
  }

  const trimmed = value.trim();
  if (trimmed.length > MAX_TEXT_LENGTH) {
    throw invalid(field, `must be at most ${MAX_TEXT_LENGTH} characters`);
  }

  return trimmed;
}

function requiredCategory(value: unknown): Category {
  if (typeof value !== "string" || !(CATEGORIES as readonly string[]).includes(value)) {
    throw invalid("category", `must be one of ${CATEGORIES.join(", ")}`);
  }

  return value as Category;
}

function requiredSeatCount(value: unknown): number {
  return boundedInteger(value, "seatsTotal", 1, "must be a whole number of at least 1");
}

function requiredPaise(value: unknown, field: string): number {
  const paise = boundedInteger(value, field, 0, "must be a whole number of paise, zero or more");

  if (paise > MAX_PRICE_PAISE) {
    throw invalid(field, `must be at most ${MAX_PRICE_PAISE}`);
  }

  return paise;
}

function futureInstant(value: unknown, now: Date): Date {
  const instant = parseInstant(value, "startsAt");

  if (instant.getTime() <= now.getTime()) {
    throw invalid("startsAt", "must be in the future");
  }

  return instant;
}

function parseInstant(value: unknown, field: string): Date {
  if (typeof value !== "string") {
    throw invalid(field, "must be an ISO-8601 date-time");
  }

  const instant = new Date(value);
  if (Number.isNaN(instant.getTime())) {
    throw invalid(field, "must be an ISO-8601 date-time");
  }

  return instant;
}

function optionalInstant(value: unknown, field: string): Date | undefined {
  const raw = text(value);
  return raw === undefined ? undefined : parseInstant(raw, field);
}

function optionalPaise(value: unknown, field: string): number | undefined {
  const raw = text(value);
  if (raw === undefined) {
    return undefined;
  }

  if (!/^\d+$/.test(raw)) {
    throw invalid(field, "must be a whole number of paise, zero or more");
  }

  const paise = Number(raw);
  if (!Number.isSafeInteger(paise)) {
    throw invalid(field, "must be a whole number of paise, zero or more");
  }

  return atMostInt4(paise, field);
}

/** An empty or whitespace-only parameter means "not filtering", not "filter on empty". */
function text(value: unknown): string | undefined {
  if (typeof value !== "string") {
    return undefined;
  }

  const trimmed = value.trim();
  return trimmed.length === 0 ? undefined : trimmed;
}

/**
 * The city is derived, never demanded: a missing, empty or whitespace-only value
 * means "work it out from the venue", exactly like the optional filters. A value
 * that is present must fit the column.
 */
function optionalCity(value: unknown): string | undefined {
  if (value === undefined || value === null) {
    return undefined;
  }

  if (typeof value !== "string") {
    throw invalid("city", "must be a string");
  }

  const trimmed = value.trim();
  if (trimmed.length === 0) {
    return undefined;
  }

  if (trimmed.length > MAX_CITY_LENGTH) {
    throw invalid("city", `must be at most ${MAX_CITY_LENGTH} characters`);
  }

  return trimmed;
}

function optionalImageUrl(value: unknown): string | null {
  if (value === undefined || value === null) {
    return null;
  }

  if (typeof value !== "string") {
    throw invalid("imageUrl", "must be an https URL");
  }

  if (value.length > MAX_IMAGE_URL_LENGTH) {
    throw invalid("imageUrl", `must be at most ${MAX_IMAGE_URL_LENGTH} characters`);
  }

  if (!isHttpsUrl(value)) {
    throw invalid("imageUrl", "must be an https URL");
  }

  return value;
}

function isHttpsUrl(value: string): boolean {
  try {
    return new URL(value).protocol === "https:";
  } catch {
    return false;
  }
}

function boundedInteger(
  value: unknown,
  field: string,
  minimum: number,
  message: string,
): number {
  if (typeof value !== "number" || !Number.isInteger(value) || value < minimum) {
    throw invalid(field, message);
  }

  return atMostInt4(value, field);
}

function atMostInt4(value: number, field: string): number {
  if (value > MAX_INT4) {
    throw invalid(field, `must be at most ${MAX_INT4}`);
  }

  return value;
}

function invalid(field: string, message: string): DomainError {
  return new DomainError("VALIDATION", `${field} ${message}.`, 400, { [field]: message });
}
