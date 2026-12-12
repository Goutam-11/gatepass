import type { Category } from "../../api/types";
import { CATEGORIES, CATEGORY_LABELS } from "../../api/types";
import type { PriceBand } from "./filters";
import { PRICE_BANDS, priceBandOf } from "./filters";

export type EventFiltersProps = {
  q: string;
  venue: string;
  category: Category | null;
  from: string;
  minPrice: number | undefined;
  maxPrice: number | undefined;
  onQChange(value: string): void;
  onVenueChange(value: string): void;
  onCategoryChange(value: Category | null): void;
  onFromChange(value: string): void;
  onPriceBandChange(band: PriceBand): void;
};

/**
 * §7.1's filter row: the header search, a venue field, category chips, a date
 * and a price band. Only the two text fields are debounced — the page owns
 * that, the component just reports intent.
 */
export function EventFilters({
  q,
  venue,
  category,
  from,
  minPrice,
  maxPrice,
  onQChange,
  onVenueChange,
  onCategoryChange,
  onFromChange,
  onPriceBandChange,
}: EventFiltersProps) {
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <input
          type="search"
          value={q}
          onChange={(event) => onQChange(event.target.value)}
          placeholder="Search events, venues…"
          aria-label="Search events"
          className="field min-w-0 flex-1"
        />
        <input
          type="text"
          value={venue}
          onChange={(event) => onVenueChange(event.target.value)}
          placeholder="Venue"
          aria-label="Venue"
          className="field w-48"
        />
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          aria-pressed={category === null}
          onClick={() => onCategoryChange(null)}
          className={category === null ? "btn bg-ink px-3 py-1.5 text-white" : "btn px-3 py-1.5"}
        >
          All
        </button>
        {CATEGORIES.map((option) => (
          <button
            key={option}
            type="button"
            aria-pressed={category === option}
            onClick={() => onCategoryChange(option)}
            className={
              category === option
                ? "btn bg-ink px-3 py-1.5 text-white"
                : "btn px-3 py-1.5 text-muted hover:text-ink"
            }
          >
            {CATEGORY_LABELS[option]}
          </button>
        ))}

        <label className="ml-auto flex items-center gap-1.5 text-sm text-muted">
          From
          <input
            type="date"
            value={from}
            onChange={(event) => onFromChange(event.target.value)}
            aria-label="From date"
            className="field w-40"
          />
        </label>

        <label className="flex items-center gap-1.5 text-sm text-muted">
          Price
          <select
            value={priceBandOf(minPrice, maxPrice)}
            onChange={(event) => onPriceBandChange(event.target.value as PriceBand)}
            aria-label="Price"
            className="field w-44"
          >
            {PRICE_BANDS.map((band) => (
              <option key={band.value} value={band.value}>
                {band.label}
              </option>
            ))}
          </select>
        </label>
      </div>
    </div>
  );
}
