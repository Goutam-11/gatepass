import type { Category } from "../api/types";
import { CATEGORY_LABELS } from "../api/types";

/**
 * D30: an event without a usable image gets a deterministic gradient keyed by
 * category. The class strings are whole literals on purpose — Tailwind scans
 * source text, so a dynamically built `from-${colour}-500` would be purged.
 */
const GRADIENTS: Record<Category, string> = {
  concert: "bg-gradient-to-br from-fuchsia-500 via-purple-600 to-indigo-800",
  conference: "bg-gradient-to-br from-sky-500 via-blue-600 to-slate-800",
  sports: "bg-gradient-to-br from-lime-500 via-emerald-600 to-teal-800",
  theatre: "bg-gradient-to-br from-amber-400 via-orange-500 to-rose-700",
  other: "bg-gradient-to-br from-stone-400 via-stone-600 to-stone-800",
};

export function placeholderClass(category: Category): string {
  return GRADIENTS[category];
}

export function placeholderLabel(category: Category): string {
  return CATEGORY_LABELS[category];
}
