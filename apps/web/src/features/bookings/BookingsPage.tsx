import { useQuery } from "@tanstack/react-query";
import { useSearchParams } from "react-router";
import { bookingsApi } from "../../api/bookings";
import { Pagination } from "../../components/Pagination";
import { BookingsError, BookingSkeletons, NoBookings } from "./BookingListStates";
import { BookingList } from "./BookingList";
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
          <BookingList
            bookings={query.data.data}
            onCancel={cancel}
            cancellingId={cancellingId}
            errorFor={errorFor}
          />

          <div className="mt-4">
            <Pagination
              page={currentPage}
              pageSize={currentPageSize}
              total={query.data.meta.total}
              noun="booking"
              pageSizeLabel="Bookings per page"
              ariaLabel="Bookings pagination"
              onPageChange={(next) => setWindow(next, currentPageSize)}
              onPageSizeChange={(nextPageSize) => setWindow(1, nextPageSize)}
            />
          </div>
        </>
      )}
    </section>
  );
}
