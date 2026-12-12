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

/** The tint each category owns, so the chips double as a legend. */
const CATEGORY_DOT: Record<Category, string> = {
  concert: "dot dot-concert",
  conference: "dot dot-conference",
  sports: "dot dot-sports",
  theatre: "dot dot-theatre",
  other: "dot dot-other",
};

/**
 * §7.1's toolbar: the search field with its hint, the venue field kept beside
 * it (the API filter needs it), the category chips, and two chip-selects for
 * the date and the price band. Only the two text fields are debounced — the
 * page owns that, the component just reports intent.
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
    <div className="toolbar">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
        <label className="search min-w-0 flex-1">
          <SearchIcon />
          <input
            type="search"
            value={q}
            onChange={(event) => onQChange(event.target.value)}
            placeholder="Search events, venues…"
            aria-label="Search events"
          />
          <kbd aria-hidden="true">⌘K</kbd>
        </label>

        <input
          type="text"
          value={venue}
          onChange={(event) => onVenueChange(event.target.value)}
          placeholder="Venue"
          aria-label="Venue"
          className="field sm:w-56"
        />
      </div>

      <div className="chips">
        <div role="group" aria-label="Category" className="flex flex-wrap items-center gap-2">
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
              <span aria-hidden="true" className={CATEGORY_DOT[option]} />
            </button>
          ))}
        </div>

        <span aria-hidden="true" className="mx-1 hidden h-5 w-px bg-line sm:block" />

        <div className="flex flex-wrap items-center gap-2 sm:ml-auto">
          <label className="chip chip-select">
            From
            <input
              type="date"
              value={from}
              onChange={(event) => onFromChange(event.target.value)}
              aria-label="From date"
              className="w-[7.75rem] cursor-pointer border-0 bg-transparent p-0 text-[0.78125rem] text-ink outline-none"
            />
          </label>

          <span className="relative inline-flex">
            <select
              value={priceBandOf(minPrice, maxPrice)}
              onChange={(event) => onPriceBandChange(event.target.value as PriceBand)}
              aria-label="Price"
              className="chip chip-select max-w-[11rem] appearance-none pr-7"
            >
              {PRICE_BANDS.map((band) => (
                <option key={band.value} value={band.value}>
                  {band.label}
                </option>
              ))}
            </select>
            <ChevronDownIcon className="pointer-events-none absolute top-1/2 right-2.5 size-3.5 -translate-y-1/2 text-muted" />
          </span>
        </div>
      </div>
    </div>
  );
}
