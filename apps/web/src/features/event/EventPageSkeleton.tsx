/**
 * The event page's loading state is the page's own frame — one hero block, the
 * title lines, two cards and the booking rail — so the page does not jump when
 * the event lands. Fixed blocks, no spinner.
 */
export function EventPageSkeleton() {
  return (
    <div className="page" data-testid="event-page-skeleton" aria-busy="true">
      <p className="sr-only" role="status">
        Loading event…
      </p>

      <div aria-hidden="true">
        <div className="skeleton mb-4 h-3 w-20 rounded-full" />

        <div className="event-grid">
          <div className="event-main">
            <div className="skeleton aspect-video w-full rounded-[1.375rem]" />
            <div className="skeleton mt-2 h-3 w-36" />
            <div className="skeleton h-10 w-3/4" />
            <div className="skeleton h-4 w-1/2" />
            <div className="skeleton h-24 w-full rounded-card" />
            <div className="skeleton h-40 w-full rounded-card" />
          </div>

          <div className="event-side">
            <div className="skeleton h-[26rem] w-full rounded-card" />
            <div className="skeleton h-24 w-full rounded-card" />
          </div>
        </div>
      </div>
    </div>
  );
}
