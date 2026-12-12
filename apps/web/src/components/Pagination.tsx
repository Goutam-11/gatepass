import { plural } from "../lib/plural";
import { ChevronDownIcon, ChevronLeftIcon, ChevronRightIcon } from "./icons";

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
 * §7.6 / D28: one window summary, the page size, and Prev/Next at the ends —
 * the same bar behind both lists. Only the noun and the page-size label differ.
 * The bar is the tear at the foot of the grid: one rule, three quiet controls.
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
  const lastPage = Math.max(1, Math.ceil(total / pageSize));

  return (
    <nav aria-label={ariaLabel} className="pager">
      <p className="pager-count">
        {`Showing ${from}–${to} of ${total} ${plural(total, noun)}`}
      </p>

      <label className="pager-size">
        {pageSizeLabel}
        <span className="relative inline-flex">
          <select
            value={pageSize}
            onChange={(changeEvent) => onPageSizeChange(Number(changeEvent.target.value))}
            aria-label={pageSizeLabel}
            className="select-mini appearance-none pr-6 tabular"
          >
            {PAGE_SIZE_OPTIONS.map((size) => (
              <option key={size} value={size}>
                {size}
              </option>
            ))}
          </select>
          <ChevronDownIcon className="pointer-events-none absolute top-1/2 right-2 size-3 -translate-y-1/2 text-muted" />
        </span>
      </label>

      <div className="pager-nav">
        <button
          type="button"
          onClick={() => onPageChange(page - 1)}
          disabled={page <= 1}
          className="icon-btn"
          aria-label="Prev"
        >
          <ChevronLeftIcon className="size-4" />
        </button>
        <span className="pager-page">{`Page ${page} of ${lastPage}`}</span>
        <button
          type="button"
          onClick={() => onPageChange(page + 1)}
          disabled={to >= total}
          className="icon-btn"
          aria-label="Next"
        >
          <ChevronRightIcon className="size-4" />
        </button>
      </div>
    </nav>
  );
}
