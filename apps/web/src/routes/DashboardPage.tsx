import { useQuery } from "@tanstack/react-query";
import { eventsApi } from "../api/gateway";
import { EventFilters } from "../features/dashboard/EventFilters";
import { toApiFilters } from "../features/dashboard/filters";
import { useDashboardFilters } from "../features/dashboard/useDashboardFilters";

export function DashboardPage() {
  const {
    filters,
    qInput,
    venueInput,
    setQInput,
    setVenueInput,
    applyFilter,
    applyPriceBand,
  } = useDashboardFilters();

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
