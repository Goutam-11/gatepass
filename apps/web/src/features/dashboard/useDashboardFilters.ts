import { useEffect, useState } from "react";
import { useSearchParams } from "react-router";
import { useDebouncedValue } from "../../lib/useDebouncedValue";
import type { FilterState, PriceBand } from "./filters";
import { clearedFilters, parseFilters, pricesForBand, toSearchParams } from "./filters";

const DEBOUNCE_MS = 300;

export type DashboardFilterControls = {
  filters: FilterState;
  qInput: string;
  venueInput: string;
  setQInput(value: string): void;
  setVenueInput(value: string): void;
  applyFilter(patch: Partial<FilterState>): void;
  applyPriceBand(band: PriceBand): void;
  clearFilters(): void;
  setPage(page: number): void;
  setPageSize(pageSize: number): void;
};

/**
 * D21 in one hook: the URL owns the filter state, the two text inputs are
 * debounced before they write it, and every non-page control resets the page.
 */
export function useDashboardFilters(): DashboardFilterControls {
  const [searchParams, setSearchParams] = useSearchParams();
  const filters = parseFilters(searchParams);

  // The inputs are local so typing is instant; the URL catches up after the debounce.
  const [qInput, setQInput] = useState(filters.q);
  const [venueInput, setVenueInput] = useState(filters.venue);
  const debouncedQ = useDebouncedValue(qInput, DEBOUNCE_MS);
  const debouncedVenue = useDebouncedValue(venueInput, DEBOUNCE_MS);

  // URL → input, for "Clear filters" and browser back/forward.
  useEffect(() => {
    const urlQ = parseFilters(searchParams).q;
    if (urlQ !== debouncedQ.trim()) {
      setQInput(urlQ);
    }
  }, [searchParams, debouncedQ]);

  useEffect(() => {
    const urlVenue = parseFilters(searchParams).venue;
    if (urlVenue !== debouncedVenue.trim()) {
      setVenueInput(urlVenue);
    }
  }, [searchParams, debouncedVenue]);

  // Input → URL, once the typing has settled. A new filter starts at page 1.
  useEffect(() => {
    const current = parseFilters(searchParams);
    const nextQ = debouncedQ.trim();
    const nextVenue = debouncedVenue.trim();

    if (nextQ === current.q && nextVenue === current.venue) {
      return;
    }

    setSearchParams(toSearchParams({ ...current, q: nextQ, venue: nextVenue, page: 1 }), {
      replace: true,
    });
  }, [debouncedQ, debouncedVenue, searchParams, setSearchParams]);

  function applyFilter(patch: Partial<FilterState>): void {
    setSearchParams(toSearchParams({ ...filters, ...patch, page: 1 }));
  }

  function applyPriceBand(band: PriceBand): void {
    const { minPrice, maxPrice } = pricesForBand(band);
    applyFilter({ minPrice, maxPrice });
  }

  /** The empty state's one action: every filter gone, back to the first page. */
  function clearFilters(): void {
    setSearchParams(toSearchParams(clearedFilters(filters)));
  }

  /** Paging never touches the filters; a size change starts a fresh window at page 1. */
  function setPage(page: number): void {
    setSearchParams(toSearchParams({ ...filters, page: Math.max(1, Math.trunc(page)) }));
  }

  function setPageSize(pageSize: number): void {
    setSearchParams(toSearchParams({ ...filters, page: 1, pageSize }));
  }

  return {
    filters,
    qInput,
    venueInput,
    setQInput,
    setVenueInput,
    applyFilter,
    applyPriceBand,
    clearFilters,
    setPage,
    setPageSize,
  };
}
