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
        <p className="mt-8 text-sm text-muted">Loading…</p>
      ) : eventsQuery.isError ? (
        <p className="mt-8 text-sm text-danger">Something went wrong.</p>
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
