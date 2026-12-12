export function DashboardEmptyState({ onClear }: { onClear(): void }) {
  return (
    <div className="mt-8 rounded-card border border-line bg-surface p-10 text-center">
      <p className="text-sm text-muted">No events match those filters.</p>
      <button type="button" onClick={onClear} className="btn mt-4 px-3 py-1.5">
        Clear filters
      </button>
    </div>
  );
}

/**
 * §7.5: the list error is fixed copy. ApiError.message can carry driver detail,
 * so it never reaches the page — Retry is the whole recovery.
 */
export function DashboardErrorState({ onRetry }: { onRetry(): void }) {
  return (
    <div className="mt-8 rounded-card border border-line bg-surface p-10 text-center">
      <p className="text-sm text-danger">We couldn't load events.</p>
      <button type="button" onClick={onRetry} className="btn mt-4 px-3 py-1.5">
        Retry
      </button>
    </div>
  );
}
