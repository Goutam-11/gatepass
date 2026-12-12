import type { Category } from "../../api/types";
import { CATEGORIES, CATEGORY_LABELS } from "../../api/types";
import { DateField } from "../../components/DateField";
import { FilterMenu } from "../../components/FilterMenu";
import { SearchIcon } from "../../components/icons";
import type { PriceBand } from "./filters";
import { PRICE_BANDS, priceBandOf } from "./filters";

export type EventFiltersProps = {
  q: string;
  venue: string;
  /** "" is "All cities". */
  city: string;
  cities: readonly string[];
  category: Category | null;
  from: string;
  minPrice: number | undefined;
  maxPrice: number | undefined;
  onQChange(value: string): void;
  onVenueChange(value: string): void;
  onCityChange(value: string): void;
  onCategoryChange(value: Category | null): void;
  onFromChange(value: string): void;
  onPriceBandChange(band: PriceBand): void;
};

/** "All cities" first, then the cities that actually have events. */
function cityOptions(cities: readonly string[]): readonly { value: string; label: string }[] {
  return [{ value: "", label: "All cities" }, ...cities.map((name) => ({ value: name, label: name }))];
}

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
  city,
  cities,
  category,
  from,
  minPrice,
  maxPrice,
  onQChange,
  onVenueChange,
  onCityChange,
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
          <FilterMenu
            label="City"
            value={city}
            options={cityOptions(cities)}
            onChange={onCityChange}
          />

          <DateField label="From" ariaLabel="From date" value={from} onChange={onFromChange} />

          <FilterMenu
            label="Price"
            value={priceBandOf(minPrice, maxPrice)}
            options={PRICE_BANDS}
            onChange={(value) => onPriceBandChange(value as PriceBand)}
          />
        </div>
      </div>
    </div>
  );
}
