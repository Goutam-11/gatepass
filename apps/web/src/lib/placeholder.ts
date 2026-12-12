import type { Category } from "../api/types";
import { CATEGORY_LABELS } from "../api/types";

/**
 * D30: an event without a usable image gets a deterministic artwork keyed by
 * category. These are component classes in styles.css rather than generated
 * Tailwind utilities, so the class strings stay whole literals and the palette
 * lives in one place.
 */
const ARTWORK: Record<Category, string> = {
  concert: "art-concert",
  conference: "art-conference",
  sports: "art-sports",
  theatre: "art-theatre",
  other: "art-other",
};

export function placeholderClass(category: Category): string {
  return ARTWORK[category];
}

export function placeholderLabel(category: Category): string {
  return CATEGORY_LABELS[category];
}
