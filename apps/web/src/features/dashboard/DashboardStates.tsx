export function DashboardEmptyState({ onClear }: { onClear(): void }) {
  return (
    <div className="card mt-6 overflow-hidden">
      <div aria-hidden="true" className="quilt-strip opacity-60" />
      <div className="flex flex-col items-center gap-3 px-6 py-14 text-center">
        <p className="card-title text-ink">No events match those filters.</p>
        <p className="max-w-sm text-[0.8125rem] text-muted">
          Try a wider date range, another category, or clear the search and start again.
        </p>
        <button type="button" onClick={onClear} className="btn btn-primary btn-sm mt-1">
          Clear filters
        </button>
      </div>
    </div>
  );
}

/**
 * §7.5: the list error is fixed copy. ApiError.message can carry driver detail,
 * so it never reaches the page — Retry is the whole recovery.
 */
export function DashboardErrorState({ onRetry }: { onRetry(): void }) {
  return (
    <div className="card mt-6 overflow-hidden border-danger/25">
      <div className="flex flex-col items-center gap-3 px-6 py-14 text-center">
        <span className="grid size-11 place-items-center rounded-full bg-danger-soft text-danger">
          <svg
            viewBox="0 0 24 24"
            className="size-5"
            fill="none"
            stroke="currentColor"
            strokeWidth={1.7}
            strokeLinecap="round"
            aria-hidden="true"
          >
            <circle cx="12" cy="12" r="8.5" />
            <path d="M12 7.5v5M12 15.8v.7" />
          </svg>
        </span>
        <p className="card-title text-ink">We couldn&apos;t load events.</p>
        <p className="max-w-sm text-[0.8125rem] text-muted">
          The list didn&apos;t come back. Retrying is safe — nothing was booked.
        </p>
        <button type="button" onClick={onRetry} className="btn btn-primary btn-sm mt-1">
          Retry
        </button>
      </div>
    </div>
  );
}
