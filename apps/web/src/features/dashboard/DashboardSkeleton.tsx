/** §7.5: loading is exactly six skeleton cards — no spinner, no layout jump. */
export const SKELETON_CARD_COUNT = 6;

/**
 * The skeletons are the ticket too: same sleeve, same tear, same stub, so the
 * grid does not jump when the real cards land. It is decoration, so the whole
 * list is hidden from assistive tech and carries no headings.
 */
export function DashboardSkeleton() {
  return (
    <ul aria-hidden="true" className="ticket-grid">
      {Array.from({ length: SKELETON_CARD_COUNT }, (_, index) => (
        <li key={index} data-testid="event-card-skeleton" className="ticket ticket-static">
          <div className="ticket-art skeleton rounded-none" />

          <div className="ticket-body">
            <div className="skeleton h-4 w-4/5" />
            <div className="skeleton h-3 w-3/5" />
            <div className="skeleton h-3 w-2/5" />
          </div>

          <div className="perf-line" aria-hidden="true" />

          <div className="ticket-foot">
            <div className="space-y-1.5">
              <div className="skeleton h-4 w-16" />
              <div className="skeleton h-2.5 w-24" />
            </div>
            <div className="skeleton h-8 w-24 rounded-[var(--radius-control)]" />
          </div>
        </li>
      ))}
    </ul>
  );
}
