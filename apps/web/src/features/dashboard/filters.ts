import type { Category, EventFilters } from "../../api/types";
import { CATEGORIES } from "../../api/types";

/**
 * The URL is the source of truth (D21): these helpers read a `?q=&page=…` query
 * into one normalised object and write it back without the default keys, so a
 * filtered, paged view is shareable and a reload lands on the same view.
 */
export const DEFAULT_PAGE_SIZE = 12;
export const MAX_PAGE_SIZE = 48;

export const PRICE_BANDS = [
  { value: "any", label: "Any price" },
  { value: "under-1000", label: "Under ₹1,000" },
  { value: "1000-2500", label: "₹1,000–₹2,500" },
  { value: "above-2500", label: "Above ₹2,500" },
] as const;

export type PriceBand = (typeof PRICE_BANDS)[number]["value"];

export type FilterState = {
  q: string;
  venue: string;
  /** "" means "All cities"; the API filter is case-insensitive. */
  city: string;
  category: Category | null;
  from: string;
  to: string;
  minPrice: number | undefined;
  maxPrice: number | undefined;
  page: number;
  pageSize: number;
};

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

export function parseFilters(params: URLSearchParams): FilterState {
  const page = readInteger(params.get("page"));
  const pageSize = readInteger(params.get("pageSize"));

  return {
    q: readText(params, "q"),
    venue: readText(params, "venue"),
    city: readText(params, "city"),
    category: readCategory(params.get("category")),
    from: readDate(params.get("from")),
    to: readDate(params.get("to")),
    minPrice: readPrice(params.get("minPrice")),
    maxPrice: readPrice(params.get("maxPrice")),
    page: page !== undefined && page >= 1 ? page : 1,
    // D28: unparseable or below 1 → the default, above 48 → 48.
    pageSize:
      pageSize !== undefined && pageSize >= 1
        ? Math.min(pageSize, MAX_PAGE_SIZE)
        : DEFAULT_PAGE_SIZE,
  };
}

/** Defaults are omitted rather than written: `page=1` never appears in the URL. */
export function toSearchParams(filters: FilterState): URLSearchParams {
  const params = new URLSearchParams();

  if (filters.q !== "") {
    params.set("q", filters.q);
  }
  if (filters.venue !== "") {
    params.set("venue", filters.venue);
  }
  if (filters.city !== "") {
    params.set("city", filters.city);
  }
  if (filters.category !== null) {
    params.set("category", filters.category);
  }
  if (filters.from !== "") {
    params.set("from", filters.from);
  }
  if (filters.to !== "") {
    params.set("to", filters.to);
  }
  if (filters.minPrice !== undefined) {
    params.set("minPrice", String(filters.minPrice));
  }
  if (filters.maxPrice !== undefined) {
    params.set("maxPrice", String(filters.maxPrice));
  }
  if (filters.page !== 1) {
    params.set("page", String(filters.page));
  }
  if (filters.pageSize !== DEFAULT_PAGE_SIZE) {
    params.set("pageSize", String(filters.pageSize));
  }

  return params;
}

/** Only defined filters cross the wire; the gateway already skips empty strings. */
export function toApiFilters(filters: FilterState): EventFilters {
  const apiFilters: EventFilters = {
    page: filters.page,
    pageSize: filters.pageSize,
  };

  if (filters.q !== "") {
    apiFilters.q = filters.q;
  }
  if (filters.venue !== "") {
    apiFilters.venue = filters.venue;
  }
  if (filters.city !== "") {
    apiFilters.city = filters.city;
  }
  if (filters.category !== null) {
    apiFilters.category = filters.category;
  }
  if (filters.from !== "") {
    apiFilters.from = filters.from;
  }
  if (filters.to !== "") {
    apiFilters.to = filters.to;
  }
  if (filters.minPrice !== undefined) {
    apiFilters.minPrice = filters.minPrice;
  }
  if (filters.maxPrice !== undefined) {
    apiFilters.maxPrice = filters.maxPrice;
  }

  return apiFilters;
}

/** The price select is a shorthand for a min/max pair in paise (D14). */
export function priceBandOf(
  minPrice: number | undefined,
  maxPrice: number | undefined,
): PriceBand {
  if (minPrice === 100000 && maxPrice === 250000) {
    return "1000-2500";
  }
  if (minPrice === 250001 && maxPrice === undefined) {
    return "above-2500";
  }
  if (minPrice === undefined && maxPrice === 100000) {
    return "under-1000";
  }

  return "any";
}

export function pricesForBand(band: PriceBand): {
  minPrice: number | undefined;
  maxPrice: number | undefined;
} {
  switch (band) {
    case "under-1000":
      return { minPrice: undefined, maxPrice: 100000 };
    case "1000-2500":
      return { minPrice: 100000, maxPrice: 250000 };
    case "above-2500":
      return { minPrice: 250001, maxPrice: undefined };
    case "any":
      return { minPrice: undefined, maxPrice: undefined };
  }
}

/** Empty-state action: drop every filter and go back to page 1, keep the chosen page size. */
export function clearedFilters(filters: FilterState): FilterState {
  return {
    q: "",
    venue: "",
    city: "",
    category: null,
    from: "",
    to: "",
    minPrice: undefined,
    maxPrice: undefined,
    page: 1,
    pageSize: filters.pageSize,
  };
}

function readText(params: URLSearchParams, key: string): string {
  return (params.get(key) ?? "").trim();
}

function readInteger(raw: string | null): number | undefined {
  if (raw === null || raw.trim() === "") {
    return undefined;
  }

  const parsed = Number(raw);
  return Number.isInteger(parsed) ? parsed : undefined;
}

function readPrice(raw: string | null): number | undefined {
  const parsed = readInteger(raw);
  return parsed !== undefined && parsed >= 0 ? parsed : undefined;
}

function readCategory(raw: string | null): Category | null {
  if (raw === null) {
    return null;
  }

  return CATEGORIES.includes(raw as Category) ? (raw as Category) : null;
}

function readDate(raw: string | null): string {
  return raw !== null && DATE_PATTERN.test(raw) ? raw : "";
}
