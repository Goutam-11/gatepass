/** §7.5: loading is exactly six skeleton cards — no spinner, no layout jump. */
export const SKELETON_CARD_COUNT = 6;

export function DashboardSkeleton() {
  return (
    <ul
      aria-hidden="true"
      className="mt-6 grid gap-5 sm:grid-cols-2 xl:grid-cols-3"
    >
      {Array.from({ length: SKELETON_CARD_COUNT }, (_, index) => (
        <li
          key={index}
          data-testid="event-card-skeleton"
          className="overflow-hidden rounded-card border border-line bg-surface"
        >
          <div className="skeleton aspect-video w-full rounded-none" />
          <div className="space-y-2 px-4 pt-4 pb-3">
            <div className="skeleton h-4 w-4/5" />
            <div className="skeleton h-3 w-3/5" />
            <div className="skeleton h-3 w-2/5" />
          </div>
          <div className="perf" />
          <div className="flex items-center justify-between gap-3 px-4 pt-3 pb-3.5">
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
