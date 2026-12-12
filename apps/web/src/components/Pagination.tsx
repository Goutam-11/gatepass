import { plural } from "../lib/plural";

const PAGE_SIZE_OPTIONS = [12, 24, 48] as const;

export type PaginationProps = {
  page: number;
  pageSize: number;
  total: number;
  /** "event" or "booking"; the copy gets the singular right via lib/plural. */
  noun: string;
  /** "Page size" on the dashboard, "Bookings per page" on My bookings. */
  pageSizeLabel: string;
  onPageChange(page: number): void;
  onPageSizeChange(pageSize: number): void;
  /** "Events pagination" / "Bookings pagination" — the landmark's name. */
  ariaLabel?: string;
};

/**
 * §7.6 / D28: one window summary, Prev/Next at the ends, and 12/24/48 — the
 * same bar behind both lists. Only the noun and the page-size label differ.
 */
export function Pagination({
  page,
  pageSize,
  total,
  noun,
  pageSizeLabel,
  onPageChange,
  onPageSizeChange,
  ariaLabel,
}: PaginationProps) {
  if (total === 0) {
    return null;
  }

  const from = (page - 1) * pageSize + 1;
  const to = Math.min(page * pageSize, total);

  return (
    <nav
      aria-label={ariaLabel}
      className="flex flex-wrap items-center justify-between gap-3 text-sm text-muted"
    >
      <p>{`Showing ${from}–${to} of ${total} ${plural(total, noun)}`}</p>

      <div className="flex items-center gap-2">
        <label className="flex items-center gap-1.5">
          {pageSizeLabel}
          <select
            value={pageSize}
            onChange={(changeEvent) => onPageSizeChange(Number(changeEvent.target.value))}
            aria-label={pageSizeLabel}
            className="field w-20"
          >
            {PAGE_SIZE_OPTIONS.map((size) => (
              <option key={size} value={size}>
                {size}
              </option>
            ))}
          </select>
        </label>

        <button
          type="button"
          onClick={() => onPageChange(page - 1)}
          disabled={page <= 1}
          className="btn border border-line bg-surface px-3 py-1.5 text-ink hover:border-ink/20 disabled:cursor-not-allowed disabled:text-muted"
        >
          Prev
        </button>
        <button
          type="button"
          onClick={() => onPageChange(page + 1)}
          disabled={to >= total}
          className="btn border border-line bg-surface px-3 py-1.5 text-ink hover:border-ink/20 disabled:cursor-not-allowed disabled:text-muted"
        >
          Next
        </button>
      </div>
    </nav>
  );
}
