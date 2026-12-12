import { useQuery } from "@tanstack/react-query";
import { useLocation, useNavigate } from "react-router";
import { eventsApi } from "../api/gateway";
import type { EventDto } from "../api/types";
import { useAuth } from "../auth/AuthContext";
import { Pagination } from "../components/Pagination";
import { DashboardHero } from "../features/dashboard/DashboardHero";
import { DashboardSkeleton } from "../features/dashboard/DashboardSkeleton";
import { DashboardEmptyState, DashboardErrorState } from "../features/dashboard/DashboardStates";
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
    setPage,
    setPageSize,
  } = useDashboardFilters();
  const { session } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const apiFilters = toApiFilters(filters);
  const eventsQuery = useQuery({
    queryKey: ["events", apiFilters],
    queryFn: () => eventsApi.list(apiFilters),
  });

  /**
   * The card is the way in, and the event page owns the booking form. A
   * signed-out booker is sent to login first, with this exact list as the way
   * back; the gate stays on the page, never on the card.
   */
  function handleBook(event: EventDto): void {
    if (session === null) {
      const returnTo = `${location.pathname}${location.search}`;
      navigate(`/login?returnTo=${encodeURIComponent(returnTo)}`);
      return;
    }

    navigate(`/events/${event.id}`);
  }

  return (
    <>
      <DashboardHero />

      <section id="events" aria-labelledby="events-heading" className="scroll-mt-28">
        <h2 id="events-heading" className="section-title">
          Upcoming events
        </h2>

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
            <ul className="ticket-grid">
              {eventsQuery.data.data.map((event, index) => (
                <li key={event.id}>
                  <EventCard event={event} onBook={handleBook} index={index + 1} />
                </li>
              ))}
            </ul>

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
          </>
        )}
      </section>
    </>
  );
}
