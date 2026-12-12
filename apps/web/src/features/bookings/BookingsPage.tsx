import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { useSearchParams } from "react-router";
import { bookingsApi } from "../../api/bookings";
import type { BookingWithEvent } from "../../api/types";
import { Pagination } from "../../components/Pagination";
import { BookingList } from "./BookingList";
import { CancelBookingDialog } from "./CancelBookingDialog";
import {
  BookingCalendarSkeleton,
  BookingsError,
  BookingSkeletons,
  NoBookings,
} from "./BookingListStates";
import { CalendarMonth } from "./CalendarMonth";
import { CalendarSide } from "./CalendarSide";
import { MonthNav, StatusFilter } from "./CalendarTools";
import {
  bookingsInMonth,
  earliestMonth,
  matchesStatus,
  nextUp,
  todayMonth,
  type Month,
  type StatusFilter as StatusFilterValue,
} from "./calendar";
import { readPage, readPageSize } from "./pagination";
import { bookingKeys } from "./queryKeys";
import { useCancelBooking } from "./useCancelBooking";

type View = "calendar" | "list";

/**
 * §7.3/§7.5/§7.6: the caller's bookings, newest first. The design opens on the
 * calendar — the month of the earliest booking on the page — with the list as
 * the toggle's second mode. `page` and `pageSize` live in the URL (D28) so a
 * paged view is shareable and survives a reload; the month and the status
 * filter are a view of that page, never a second request.
 */
export function BookingsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const page = readPage(searchParams.get("page"));
  const pageSize = readPageSize(searchParams.get("pageSize"));

  const [view, setView] = useState<View>("calendar");
  const [status, setStatus] = useState<StatusFilterValue>("all");
  const [month, setMonth] = useState<Month | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [cancelTarget, setCancelTarget] = useState<BookingWithEvent | null>(null);

  const query = useQuery({
    queryKey: bookingKeys.list(page, pageSize),
    queryFn: () => bookingsApi.mine(page, pageSize),
  });

  const { cancelAsync, clearError, cancellingId, errorFor } = useCancelBooking();

  // The API clamps a page past the end, so the response's meta is the truth
  // about what is on screen; the URL only ever holds a request.
  const meta = query.data?.meta;
  const currentPage = meta?.page ?? page;
  const currentPageSize = meta?.pageSize ?? pageSize;

  const bookings = query.data?.data ?? [];
  // The month is a latch: it starts on the earliest booking on the page and
  // only the month switcher moves it, so a refetch after a cancel never jumps.
  const visibleMonth = month ?? earliestMonth(bookings) ?? todayMonth();

  const shown = bookings.filter((booking) => matchesStatus(booking, status));
  const inMonth = bookingsInMonth(shown, visibleMonth);
  const selected = inMonth.find((booking) => booking.id === selectedId) ?? inMonth[0] ?? null;
  const next = nextUp(bookings);
  const hasSide = selected !== null || next !== null;

  function setWindow(nextPage: number, nextPageSize: number): void {
    setSearchParams({ page: String(nextPage), pageSize: String(nextPageSize) });
  }

  /** Both the panel and the rows ask; the page owns the one dialog. */
  function requestCancel(booking: BookingWithEvent): void {
    clearError();
    setCancelTarget(booking);
  }

  function closeCancel(): void {
    setCancelTarget(null);
  }

  async function confirmCancel(): Promise<void> {
    if (cancelTarget !== null) {
      await cancelAsync(cancelTarget.id);
    }
  }

  return (
    <section aria-labelledby="bookings-heading" className="page">
      <header className="page-head">
        <div>
          <p className="eyebrow">Your season</p>
          <h1 id="bookings-heading" className="page-title">
            My bookings
          </h1>
        </div>

        <div className="page-tools">
          {view === "calendar" ? <MonthNav month={visibleMonth} onChange={setMonth} /> : null}

          <div className="seg-toggle" role="group" aria-label="View">
            <button
              type="button"
              aria-pressed={view === "calendar"}
              onClick={() => setView("calendar")}
            >
              Calendar
            </button>
            <button type="button" aria-pressed={view === "list"} onClick={() => setView("list")}>
              List
            </button>
          </div>

          <StatusFilter value={status} onChange={setStatus} />
        </div>
      </header>

      {query.isPending ? (
        view === "calendar" ? (
          <BookingCalendarSkeleton />
        ) : (
          <BookingSkeletons />
        )
      ) : query.isError ? (
        <BookingsError onRetry={() => void query.refetch()} />
      ) : query.data.data.length === 0 ? (
        <NoBookings />
      ) : (
        <>
          {view === "calendar" ? (
            <div className={hasSide ? "cal-wrap" : "cal-wrap grid-cols-1"}>
              <CalendarMonth
                month={visibleMonth}
                bookings={shown}
                selectedId={selected?.id ?? null}
                onSelect={setSelectedId}
                onShowAll={() => setView("list")}
              />

              {hasSide ? (
                <CalendarSide selected={selected} next={next} onRequestCancel={requestCancel} />
              ) : null}
            </div>
          ) : (
            <BookingList bookings={shown} onCancelRequest={requestCancel} />
          )}

          <div className="mt-6">
            <Pagination
              page={currentPage}
              pageSize={currentPageSize}
              total={query.data.meta.total}
              noun="booking"
              pageSizeLabel="Bookings per page"
              ariaLabel="Bookings pagination"
              onPageChange={(nextPage) => setWindow(nextPage, currentPageSize)}
              onPageSizeChange={(nextPageSize) => setWindow(1, nextPageSize)}
            />
          </div>
        </>
      )}

      {cancelTarget === null ? null : (
        <CancelBookingDialog
          booking={cancelTarget}
          busy={cancellingId === cancelTarget.id}
          error={errorFor(cancelTarget.id)}
          onClose={closeCancel}
          onConfirm={confirmCancel}
        />
      )}
    </section>
  );
}
