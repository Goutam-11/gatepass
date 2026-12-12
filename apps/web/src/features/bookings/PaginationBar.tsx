import { plural } from "../../lib/plural";
import { PAGE_SIZE_OPTIONS, pageWindow } from "./pagination";

export type PaginationBarProps = {
  page: number;
  pageSize: number;
  total: number;
  onPrevious: () => void;
  onNext: () => void;
  onPageSizeChange: (pageSize: number) => void;
};

/** §7.6: `Showing 1–12 of 47 bookings`, Prev/Next, and 12/24/48 per page. */
export function PaginationBar({
  page,
  pageSize,
  total,
  onPrevious,
  onNext,
  onPageSizeChange,
}: PaginationBarProps) {
  const bounds = pageWindow(page, pageSize, total);
  if (bounds === null) {
    return null;
  }

  const lastPage = Math.max(1, Math.ceil(total / pageSize));

  return (
    <nav
      aria-label="Bookings pagination"
      className="mt-4 flex flex-wrap items-center justify-between gap-3 text-sm text-muted"
    >
      <p>
        Showing {bounds.from}–{bounds.to} of {total} {plural(total, "booking")}
      </p>

      <div className="flex items-center gap-2">
        <label className="flex items-center gap-2">
          <span>Bookings per page</span>
          <select
            value={String(pageSize)}
            onChange={(changeEvent) => onPageSizeChange(Number(changeEvent.target.value))}
            className="field w-auto py-1"
          >
            {PAGE_SIZE_OPTIONS.map((option) => (
              <option key={option} value={String(option)}>
                {option}
              </option>
            ))}
          </select>
        </label>

        <button
          type="button"
          onClick={onPrevious}
          disabled={page <= 1}
          className="btn border border-line bg-surface px-3 py-1.5 text-ink hover:border-ink/20"
        >
          Prev
        </button>
        <button
          type="button"
          onClick={onNext}
          disabled={page >= lastPage}
          className="btn border border-line bg-surface px-3 py-1.5 text-ink hover:border-ink/20"
        >
          Next
        </button>
      </div>
    </nav>
  );
}
