import type { Category } from "../../api/types";
import { CATEGORIES, CATEGORY_LABELS } from "../../api/types";
import { ChevronDownIcon, SearchIcon } from "../../components/icons";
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

/** The dot that carries each category's tint, so the chips double as a legend. */
const CATEGORY_DOT: Record<Category, string> = {
  concert: "bg-pink",
  conference: "bg-peri",
  sports: "bg-teal",
  theatre: "bg-orange",
  other: "bg-lime",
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
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
        <label className="group flex min-h-[2.875rem] min-w-0 flex-1 items-center gap-2.5 rounded-xl border border-line bg-surface px-3.5 transition-[border-color,box-shadow] duration-150 focus-within:border-teal focus-within:shadow-[0_0_0_3px_rgb(29_71_68/0.12)]">
          <SearchIcon className="size-[18px] shrink-0 text-muted" />
          <input
            type="search"
            value={q}
            onChange={(event) => onQChange(event.target.value)}
            placeholder="Search events, venues…"
            aria-label="Search events"
            className="min-w-0 flex-1 border-0 bg-transparent py-2.5 text-sm text-ink outline-none placeholder:text-muted"
          />
        </label>

        <input
          type="text"
          value={venue}
          onChange={(event) => onVenueChange(event.target.value)}
          placeholder="Venue"
          aria-label="Venue"
          className="field sm:w-48"
        />
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          aria-pressed={category === null}
          onClick={() => onCategoryChange(null)}
          className="chip"
        >
          All
        </button>

        {CATEGORIES.map((option) => (
          <button
            key={option}
            type="button"
            aria-pressed={category === option}
            onClick={() => onCategoryChange(option)}
            className="chip"
          >
            {CATEGORY_LABELS[option]}
            <span
              aria-hidden="true"
              className={`size-[7px] rounded-full ${CATEGORY_DOT[option]}`}
            />
          </button>
        ))}

        <span aria-hidden="true" className="mx-1 h-5 w-px bg-line" />

        <div className="ml-auto flex flex-wrap items-center gap-2">
          <label className="flex items-center gap-2 text-[0.8125rem] text-muted">
            From
            <input
              type="date"
              value={from}
              onChange={(event) => onFromChange(event.target.value)}
              aria-label="From date"
              className="field w-[9.5rem] py-1.5"
            />
          </label>

          <label className="relative flex items-center gap-2 text-[0.8125rem] text-muted">
            Price
            <span className="relative">
              <select
                value={priceBandOf(minPrice, maxPrice)}
                onChange={(event) => onPriceBandChange(event.target.value as PriceBand)}
                aria-label="Price"
                className="field w-[10.5rem] appearance-none py-1.5 pr-8"
              >
                {PRICE_BANDS.map((band) => (
                  <option key={band.value} value={band.value}>
                    {band.label}
                  </option>
                ))}
              </select>
              <ChevronDownIcon className="pointer-events-none absolute top-1/2 right-2.5 size-3.5 -translate-y-1/2 text-muted" />
            </span>
          </label>
        </div>
      </div>
    </div>
  );
}
