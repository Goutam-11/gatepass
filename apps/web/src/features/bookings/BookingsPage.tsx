import { useQuery } from "@tanstack/react-query";
import { useSearchParams } from "react-router";
import { bookingsApi } from "../../api/bookings";
import { BookingsError, BookingSkeletons, NoBookings } from "./BookingListStates";
import { BookingRow } from "./BookingRow";
import { PaginationBar } from "./PaginationBar";
import { readPage, readPageSize } from "./pagination";
import { bookingKeys } from "./queryKeys";
import { useCancelBooking } from "./useCancelBooking";

/**
 * §7.3/§7.5/§7.6: the caller's bookings, newest first. `page` and `pageSize`
 * live in the URL (D28) so a paged view is shareable and survives a reload;
 * every list state — loading, empty, error, rows — is rendered here.
 */
export function BookingsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const page = readPage(searchParams.get("page"));
  const pageSize = readPageSize(searchParams.get("pageSize"));

  const query = useQuery({
    queryKey: bookingKeys.list(page, pageSize),
    queryFn: () => bookingsApi.mine(page, pageSize),
  });

  const { cancel, cancellingId, errorFor } = useCancelBooking();

  // The API clamps a page past the end, so the response's meta is the truth
  // about what is on screen; the URL only ever holds a request.
  const meta = query.data?.meta;
  const currentPage = meta?.page ?? page;
  const currentPageSize = meta?.pageSize ?? pageSize;

  function setWindow(nextPage: number, nextPageSize: number): void {
    setSearchParams({ page: String(nextPage), pageSize: String(nextPageSize) });
  }

  return (
    <section aria-labelledby="bookings-heading">
      <h1 id="bookings-heading" className="text-2xl font-semibold tracking-tight">
        My bookings
      </h1>

      {query.isPending ? (
        <BookingSkeletons />
      ) : query.isError ? (
        <BookingsError onRetry={() => void query.refetch()} />
      ) : query.data.data.length === 0 ? (
        <NoBookings />
      ) : (
        <>
          <ul className="mt-6 divide-y divide-line rounded-card border border-line bg-surface">
            {query.data.data.map((booking) => (
              <BookingRow
                key={booking.id}
                booking={booking}
                onCancel={() => cancel(booking.id)}
                cancelling={cancellingId === booking.id}
                error={errorFor(booking.id)}
              />
            ))}
          </ul>

          <PaginationBar
            page={currentPage}
            pageSize={currentPageSize}
            total={query.data.meta.total}
            onPrevious={() => setWindow(currentPage - 1, currentPageSize)}
            onNext={() => setWindow(currentPage + 1, currentPageSize)}
            onPageSizeChange={(nextPageSize) => setWindow(1, nextPageSize)}
          />
        </>
      )}
    </section>
  );
}
