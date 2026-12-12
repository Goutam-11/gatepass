import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useLocation, useNavigate } from "react-router";
import { eventsApi } from "../api/gateway";
import type { EventDto } from "../api/types";
import { useAuth } from "../auth/AuthContext";
import { BookingModal } from "../features/booking/BookingModal";
import { EventCard } from "../features/dashboard/EventCard";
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
    clearFilters,
  } = useDashboardFilters();
  const { session } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [bookingEvent, setBookingEvent] = useState<EventDto | null>(null);

  const apiFilters = toApiFilters(filters);
  const eventsQuery = useQuery({
    queryKey: ["events", apiFilters],
    queryFn: () => eventsApi.list(apiFilters),
  });

  function handleBook(event: EventDto): void {
    if (session === null) {
      const returnTo = `${location.pathname}${location.search}`;
      navigate(`/login?returnTo=${encodeURIComponent(returnTo)}`);
      return;
    }

    setBookingEvent(event);
  }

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
        <ul aria-hidden="true" className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 6 }, (_, index) => (
            <li
              key={index}
              data-testid="event-card-skeleton"
              className="overflow-hidden rounded-card border border-line bg-surface"
            >
              <div className="aspect-video w-full bg-line/30" />
              <div className="space-y-2 p-4">
                <div className="h-3 w-24 rounded bg-line/30" />
                <div className="h-4 w-3/4 rounded bg-line/30" />
                <div className="h-3 w-full rounded bg-line/30" />
                <div className="h-9 w-full rounded bg-line/30" />
              </div>
            </li>
          ))}
        </ul>
      ) : eventsQuery.isError ? (
        <div className="mt-8 rounded-card border border-line bg-surface p-10 text-center">
          <p className="text-sm text-danger">We couldn't load events.</p>
          <button
            type="button"
            onClick={() => void eventsQuery.refetch()}
            className="btn mt-4 px-3 py-1.5"
          >
            Retry
          </button>
        </div>
      ) : eventsQuery.data.data.length === 0 ? (
        <div className="mt-8 rounded-card border border-line bg-surface p-10 text-center">
          <p className="text-sm text-muted">No events match those filters.</p>
          <button type="button" onClick={clearFilters} className="btn mt-4 px-3 py-1.5">
            Clear filters
          </button>
        </div>
      ) : (
        <ul className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {eventsQuery.data.data.map((event) => (
            <li key={event.id}>
              <EventCard event={event} onBook={handleBook} />
            </li>
          ))}
        </ul>
      )}

      {bookingEvent !== null ? (
        <BookingModal event={bookingEvent} onClose={() => setBookingEvent(null)} />
      ) : null}
    </section>
  );
}
