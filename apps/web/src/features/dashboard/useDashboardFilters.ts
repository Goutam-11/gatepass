import { useEffect, useRef, useState } from "react";
import { useSearchParams } from "react-router";
import { useDebouncedValue } from "../../lib/useDebouncedValue";
import type { FilterState, PriceBand } from "./filters";
import { clearedFilters, parseFilters, pricesForBand, toSearchParams } from "./filters";

/** D21: long enough that a whole word is one request, short enough to feel live. */
const DEBOUNCE_MS = 400;

export type DashboardFilterOptions = {
  /**
   * A city to show as selected before the URL says anything: the detected city,
   * and only when the catalogue actually has events in it. It filters the grid
   * but is never written into the URL until the visitor touches the city
   * control — a shared link must not inherit someone else's location.
   */
  preselectCity?: string | null;
};

export type DashboardFilterControls = {
  filters: FilterState;
  qInput: string;
  venueInput: string;
  setQInput(value: string): void;
  setVenueInput(value: string): void;
  applyFilter(patch: Partial<FilterState>): void;
  applyPriceBand(band: PriceBand): void;
  setCity(city: string): void;
  clearFilters(): void;
  setPage(page: number): void;
  setPageSize(pageSize: number): void;
};

type TextFilters = { q: string; venue: string };

/**
 * D21 in one hook: the URL owns the filter state, the two text inputs are
 * debounced before they write it, and every non-page control resets the page.
 *
 * The two directions must not fight. The URL is the *stale* side while a burst
 * is being typed, so the URL → input effect only resets the field for a
 * navigation the hook did not write itself — Back/Forward, a shared link,
 * Clear filters — never for its own echo. `written` is that memory; the
 * input → URL effect stamps it before asking the router to change the URL.
 *
 * The city has a third, local layer: a detected-city default that filters the
 * grid without being part of the URL, until the visitor picks a city.
 */
export function useDashboardFilters({
  preselectCity = null,
}: DashboardFilterOptions = {}): DashboardFilterControls {
  const [searchParams, setSearchParams] = useSearchParams();
  const parsed = parseFilters(searchParams);

  // The inputs are local so typing is instant; the URL catches up after the debounce.
  const [qInput, setQInput] = useState(parsed.q);
  const [venueInput, setVenueInput] = useState(parsed.venue);
  const debouncedQ = useDebouncedValue(qInput, DEBOUNCE_MS);
  const debouncedVenue = useDebouncedValue(venueInput, DEBOUNCE_MS);

  // What this hook last asked the URL to say. A URL value that matches it is
  // our own echo, not a navigation, and must never overwrite the field.
  const written = useRef<TextFilters>({ q: parsed.q, venue: parsed.venue });

  // The one-time detected-city default, and whether the visitor has taken over.
  const [presetCity, setPresetCity] = useState<string | null>(null);
  const cityTouched = useRef(false);

  useEffect(() => {
    if (cityTouched.current || presetCity !== null || preselectCity === null) {
      return;
    }

    if (parseFilters(searchParams).city !== "") {
      return;
    }

    setPresetCity(preselectCity);
  }, [preselectCity, presetCity, searchParams]);

  // The grid and the city control read this; the URL-writing helpers below
  // deliberately read `parsed`, so a preset never leaks into a shared link.
  const city = parsed.city !== "" ? parsed.city : (presetCity ?? "");
  const filters: FilterState = { ...parsed, city };

  // URL → input, for "Clear filters" and browser back/forward.
  useEffect(() => {
    const url = parseFilters(searchParams);

    if (url.q !== written.current.q) {
      written.current.q = url.q;
      setQInput(url.q);
    }

    if (url.venue !== written.current.venue) {
      written.current.venue = url.venue;
      setVenueInput(url.venue);
    }
  }, [searchParams]);

  // Input → URL, once the burst has settled into exactly these values. A stale
  // debounced value (the URL→input reset just landed, or a keystroke is still
  // in flight) is skipped rather than written back.
  useEffect(() => {
    const current = parseFilters(searchParams);
    const nextQ = debouncedQ.trim();
    const nextVenue = debouncedVenue.trim();

    if (nextQ !== qInput.trim() || nextVenue !== venueInput.trim()) {
      return;
    }

    if (nextQ === current.q && nextVenue === current.venue) {
      return;
    }

    written.current = { q: nextQ, venue: nextVenue };
    setSearchParams(toSearchParams({ ...current, q: nextQ, venue: nextVenue, page: 1 }), {
      replace: true,
    });
  }, [debouncedQ, debouncedVenue, qInput, venueInput, searchParams, setSearchParams]);

  function applyFilter(patch: Partial<FilterState>): void {
    setSearchParams(toSearchParams({ ...parsed, ...patch, page: 1 }));
  }

  function applyPriceBand(band: PriceBand): void {
    const { minPrice, maxPrice } = pricesForBand(band);
    applyFilter({ minPrice, maxPrice });
  }

  /** Touching the city control ends the preset and records the choice in the URL. */
  function setCity(next: string): void {
    cityTouched.current = true;
    setPresetCity(null);
    setSearchParams(toSearchParams({ ...parsed, city: next, page: 1 }));
  }

  /** The empty state's one action: every filter gone, back to the first page. */
  function clearFilters(): void {
    setSearchParams(toSearchParams(clearedFilters(parsed)));
  }

  /** Paging never touches the filters; a size change starts a fresh window at page 1. */
  function setPage(page: number): void {
    setSearchParams(toSearchParams({ ...parsed, page: Math.max(1, Math.trunc(page)) }));
  }

  function setPageSize(pageSize: number): void {
    setSearchParams(toSearchParams({ ...parsed, page: 1, pageSize }));
  }

  return {
    filters,
    qInput,
    venueInput,
    setQInput,
    setVenueInput,
    applyFilter,
    applyPriceBand,
    setCity,
    clearFilters,
    setPage,
    setPageSize,
  };
}
