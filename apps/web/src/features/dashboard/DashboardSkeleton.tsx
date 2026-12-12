/** §7.5: loading is exactly six skeleton cards — no spinner, no layout jump. */
export const SKELETON_CARD_COUNT = 6;

export function DashboardSkeleton() {
  return (
    <ul aria-hidden="true" className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {Array.from({ length: SKELETON_CARD_COUNT }, (_, index) => (
        <li
          key={index}
          data-testid="event-card-skeleton"
          className="overflow-hidden rounded-card border border-line bg-surface"
        >
          <div className="aspect-video w-full bg-line/30" />
          <div className="space-y-2 p-4">
            <div className="h-3 w-24 rounded bg-line/30" />
            <div className="h-4 w-3/4 rounded bg-line/30" />
            <div className="h-3 w-full rounded bg-line/30" />
            <div className="h-9 w-full rounded bg-line/30" />
          </div>
        </li>
      ))}
    </ul>
  );
}
