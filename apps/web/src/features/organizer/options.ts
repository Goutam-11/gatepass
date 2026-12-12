import { CATEGORIES, CATEGORY_LABELS } from "../../api/types";
import type { FilterMenuOption } from "../../components/FilterMenu";
import type { SelectOption } from "../../components/SelectField";

/**
 * The five categories, named once. The forms ask for one (no "all": an event
 * needs a category), while the console's filter puts them behind an "all" row,
 * and both read the same labels so the two vocabularies cannot drift.
 */
export const CATEGORY_CHOICES: readonly SelectOption[] = CATEGORIES.map((category) => ({
  value: category,
  label: CATEGORY_LABELS[category],
}));

export const CATEGORY_FILTER_OPTIONS: readonly FilterMenuOption[] = [
  { value: "all", label: "All categories" },
  ...CATEGORY_CHOICES,
];
