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
  const lastPage = Math.max(1, Math.ceil(total / pageSize));

  return (
    <nav
      aria-label={ariaLabel}
      className="flex flex-wrap items-center justify-between gap-4 border-t border-line pt-4 text-[0.8125rem] text-muted"
    >
      <p className="tabular">
        {`Showing ${from}–${to} of ${total} ${plural(total, noun)}`}
      </p>

      <div className="flex flex-wrap items-center gap-3">
        <label className="flex items-center gap-2">
          {pageSizeLabel}
          <span className="relative">
            <select
              value={pageSize}
              onChange={(changeEvent) => onPageSizeChange(Number(changeEvent.target.value))}
              aria-label={pageSizeLabel}
              className="field w-[4.5rem] appearance-none py-1.5 pr-7 text-[0.8125rem] tabular"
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

        <span className="tabular text-ink-2" aria-hidden="true">
          {`Page ${page} of ${lastPage}`}
        </span>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => onPageChange(page - 1)}
            disabled={page <= 1}
            className="btn btn-ghost px-2.5"
            aria-label="Prev"
          >
            <ChevronLeftIcon className="size-4" />
          </button>
          <button
            type="button"
            onClick={() => onPageChange(page + 1)}
            disabled={to >= total}
            className="btn btn-ghost px-2.5"
            aria-label="Next"
          >
            <ChevronRightIcon className="size-4" />
          </button>
        </div>
      </div>
    </nav>
  );
}
