import { plural } from "../../lib/plural";
import { PAGE_SIZE_OPTIONS } from "./filters";

export type PaginationProps = {
  page: number;
  pageSize: number;
  total: number;
  onPrev(): void;
  onNext(): void;
  onPageSizeChange(pageSize: number): void;
};

/** §7.6 / D28: one window summary, Prev/Next at the ends, and 12/24/48. */
export function Pagination({
  page,
  pageSize,
  total,
  onPrev,
  onNext,
  onPageSizeChange,
}: PaginationProps) {
  if (total === 0) {
    return null;
  }

  const from = (page - 1) * pageSize + 1;
  const to = Math.min(page * pageSize, total);
  const atStart = page <= 1;
  const atEnd = to >= total;

  return (
    <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4 text-sm text-muted">
      <p>{`Showing ${from}–${to} of ${total} ${plural(total, "event")}`}</p>

      <div className="flex items-center gap-2">
        <label className="flex items-center gap-1.5">
          Page size
          <select
            value={pageSize}
            onChange={(event) => onPageSizeChange(Number(event.target.value))}
            aria-label="Page size"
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
          onClick={onPrev}
          disabled={atStart}
          className="btn px-3 py-1.5 disabled:cursor-not-allowed disabled:text-muted"
        >
          Prev
        </button>
        <button
          type="button"
          onClick={onNext}
          disabled={atEnd}
          className="btn px-3 py-1.5 disabled:cursor-not-allowed disabled:text-muted"
        >
          Next
        </button>
      </div>
    </div>
  );
}
