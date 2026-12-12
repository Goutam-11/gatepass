import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useSearchParams } from "react-router";
import { eventsApi } from "../api/gateway";
import { useDebouncedValue } from "../lib/useDebouncedValue";
import { EventFilters } from "../features/dashboard/EventFilters";
import type { FilterState, PriceBand } from "../features/dashboard/filters";
import {
  parseFilters,
  pricesForBand,
  toApiFilters,
  toSearchParams,
} from "../features/dashboard/filters";

const DEBOUNCE_MS = 300;

export function DashboardPage() {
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

  const apiFilters = toApiFilters(filters);
  const eventsQuery = useQuery({
    queryKey: ["events", apiFilters],
    queryFn: () => eventsApi.list(apiFilters),
  });

  return (
    <section>
      <header className="mb-6">
        <h1 className="text-2xl font-semibold tracking-tight">Upcoming events</h1>
      </header>

      <EventFilters
        q={qInput}
        venue={venueInput}
        category={filters.category}
        from={filters.from}
        minPrice={filters.minPrice}
        maxPrice={filters.maxPrice}
        onQChange={setQInput}
        onVenueChange={setVenueInput}
        onCategoryChange={(category) => applyFilter({ category })}
        onFromChange={(from) => applyFilter({ from })}
        onPriceBandChange={applyPriceBand}
      />

      {eventsQuery.isPending ? (
        <p className="mt-8 text-sm text-muted">Loading…</p>
      ) : eventsQuery.isError ? (
        <p className="mt-8 text-sm text-danger">Something went wrong.</p>
      ) : (
        <ul className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {eventsQuery.data.data.map((event) => (
            <li key={event.id}>{event.name}</li>
          ))}
        </ul>
      )}
    </section>
  );
}
