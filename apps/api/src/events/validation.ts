import type { Category } from "../generated/prisma/enums.js";
import { DomainError } from "../lib/errors.js";
import { normalizeEventCode } from "../lib/eventCode.js";
import type { EventDraft, EventFilter, EventPatch, PageRequest } from "./types.js";

export type ParsedEventQuery = { filter: EventFilter; page: PageRequest };

/** D28: the list envelope defaults to a dozen cards and refuses to render more than four rows of them. */
export const DEFAULT_PAGE_SIZE = 12;
export const MAX_PAGE_SIZE = 48;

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

  return {
    code: normalizeEventCode(body.code),
    name: requiredText(body.name, "name"),
    venue: requiredText(body.venue, "venue"),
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

  return { filter: parseFilter(query), page: parsePage(query) };
}

function parseFilter(query: Record<string, unknown>): EventFilter {
  const filter: EventFilter = {};

  const q = text(query.q);
  if (q !== undefined) filter.q = q;

  const venue = text(query.venue);
  if (venue !== undefined) filter.venue = venue;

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

function parsePage(query: Record<string, unknown>): PageRequest {
  return { page: requestedPage(query.page), pageSize: requestedPageSize(query.pageSize) };
}

/** Page 0, page -2 and page "second" all mean the first page, not an error. */
function requestedPage(value: unknown): number {
  const parsed = wholeNumber(text(value));
  return parsed !== undefined && parsed >= 1 ? parsed : 1;
}

function requestedPageSize(value: unknown): number {
  const parsed = wholeNumber(text(value));

  if (parsed === undefined || parsed < 1) {
    return DEFAULT_PAGE_SIZE;
  }

  return Math.min(parsed, MAX_PAGE_SIZE);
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
  return boundedInteger(value, field, 0, "must be a whole number of paise, zero or more");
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

  const paise = wholeNumber(raw);
  if (paise === undefined) {
    throw invalid(field, "must be a whole number of paise, zero or more");
  }

  return atMostInt4(paise, field);
}

/** Query-string values arrive as text; only a run of digits is a whole, safe number. */
function wholeNumber(text: string | undefined): number | undefined {
  if (text === undefined || !/^\d+$/.test(text)) {
    return undefined;
  }

  const parsed = Number(text);
  return Number.isSafeInteger(parsed) ? parsed : undefined;
}

function text(value: unknown): string | undefined {
  if (typeof value !== "string") {
    return undefined;
  }

  const trimmed = value.trim();
  return trimmed.length === 0 ? undefined : trimmed;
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
