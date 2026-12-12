import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useLocation, useNavigate } from "react-router";
import { eventsApi } from "../api/gateway";
import type { EventDto } from "../api/types";
import { useAuth } from "../auth/AuthContext";
import { BookingModal } from "../features/booking/BookingModal";
import { DashboardSkeleton } from "../features/dashboard/DashboardSkeleton";
import { DashboardEmptyState, DashboardErrorState } from "../features/dashboard/DashboardStates";
import { EventCard } from "../features/dashboard/EventCard";
import { EventFilters } from "../features/dashboard/EventFilters";
import { Pagination } from "../components/Pagination";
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
    setPage,
    setPageSize,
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
        <DashboardSkeleton />
      ) : eventsQuery.isError ? (
        <DashboardErrorState onRetry={() => void eventsQuery.refetch()} />
      ) : eventsQuery.data.data.length === 0 ? (
        <DashboardEmptyState onClear={clearFilters} />
      ) : (
        <>
          <ul className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {eventsQuery.data.data.map((event) => (
              <li key={event.id}>
                <EventCard event={event} onBook={handleBook} />
              </li>
            ))}
          </ul>

          <div className="mt-6 border-t border-line pt-4">
            <Pagination
              page={eventsQuery.data.meta.page}
              pageSize={eventsQuery.data.meta.pageSize}
              total={eventsQuery.data.meta.total}
              noun="event"
              pageSizeLabel="Page size"
              ariaLabel="Events pagination"
              onPageChange={(next) => setPage(next)}
              onPageSizeChange={setPageSize}
            />
          </div>
        </>
      )}

      {bookingEvent !== null ? (
        <BookingModal event={bookingEvent} onClose={() => setBookingEvent(null)} />
      ) : null}
    </section>
  );
}
