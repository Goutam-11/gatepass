import { useMemo } from "react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useLocation, useNavigate } from "react-router";
import { eventsApi } from "../api/gateway";
import type { EventDto } from "../api/types";
import { useAuth } from "../auth/AuthContext";
import { Pagination } from "../components/Pagination";
import { cityWithEvents, withDetectedFirst } from "../features/dashboard/cities";
import { DashboardHero } from "../features/dashboard/DashboardHero";
import { DashboardSkeleton } from "../features/dashboard/DashboardSkeleton";
import { DashboardEmptyState, DashboardErrorState } from "../features/dashboard/DashboardStates";
import { EventCard } from "../features/dashboard/EventCard";
import { EventFilters } from "../features/dashboard/EventFilters";
import { toApiFilters } from "../features/dashboard/filters";
import { useDashboardFilters } from "../features/dashboard/useDashboardFilters";
import { useEventCities } from "../features/dashboard/useEventCities";
import { useDocumentMeta } from "../lib/useDocumentMeta";
import { useGeo } from "../lib/useGeo";

export function DashboardPage() {
  const { city: detectedCity } = useGeo();
  const cities = useEventCities();
  // The detected city leads the headline only when the catalogue has events
  // there; the same match feeds the filter's one-time preselection.
  const heroCities = useMemo(
    () => withDetectedFirst(cities, detectedCity),
    [cities, detectedCity],
  );
  const {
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
  } = useDashboardFilters({ preselectCity: cityWithEvents(cities, detectedCity) });
  const { session } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  // `/` is the sitemap's front door. The filters live in the query string and
  // never in the canonical: one catalogue, one indexable URL.
  useDocumentMeta({
    title: "Events in Jaipur, Mumbai, Bengaluru and New Delhi · Gatepass",
    description:
      "Browse nine upcoming events in four cities — concerts, conferences, sport, theatre and food. Prices in INR, seats held instantly, free cancellation.",
    path: "/",
    type: "website",
  });

  const apiFilters = toApiFilters(filters);
  const eventsQuery = useQuery({
    queryKey: ["events", apiFilters],
    queryFn: () => eventsApi.list(apiFilters),
    // A new filter or page keeps the previous answer on screen (dimmed, marked
    // busy) instead of collapsing the grid to six skeletons for every request.
    placeholderData: keepPreviousData,
  });

  const eventCount = eventsQuery.data?.data.length ?? 0;
  const keepingPrevious = eventsQuery.isFetching && eventCount > 0;
  // Nothing to keep — first load, or a stale empty answer — still gets the
  // skeleton, so an empty list never pretends to be the next result.
  const showSkeleton = eventsQuery.isPending || (eventsQuery.isFetching && eventCount === 0);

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
      <DashboardHero cities={heroCities} />

      <section id="events" aria-labelledby="events-heading" className="scroll-mt-28">
        <h2 id="events-heading" className="section-title">
          Upcoming events
        </h2>

        <EventFilters
          q={qInput}
          venue={venueInput}
          city={filters.city}
          cities={cities}
          category={filters.category}
          from={filters.from}
          minPrice={filters.minPrice}
          maxPrice={filters.maxPrice}
          onQChange={setQInput}
          onVenueChange={setVenueInput}
          onCityChange={setCity}
          onCategoryChange={(category) => applyFilter({ category })}
          onFromChange={(from) => applyFilter({ from })}
          onPriceBandChange={applyPriceBand}
        />

        {showSkeleton ? (
          <DashboardSkeleton />
        ) : eventsQuery.isError ? (
          <DashboardErrorState onRetry={() => void eventsQuery.refetch()} />
        ) : eventsQuery.data === undefined || eventsQuery.data.data.length === 0 ? (
          <DashboardEmptyState onClear={clearFilters} />
        ) : (
          <>
            <ul
              data-testid="event-grid"
              aria-busy={eventsQuery.isFetching}
              className={
                keepingPrevious
                  ? "ticket-grid opacity-60 transition-opacity duration-200"
                  : "ticket-grid transition-opacity duration-200"
              }
            >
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
