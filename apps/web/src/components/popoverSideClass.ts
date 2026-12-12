import type { PopoverSide } from "../lib/popoverPlacement";

/**
 * The one class that decides which side a popover hangs from. Both strings are
 * written out so Tailwind's scanner sees them; the components only ever pick
 * one of the two.
 */
export function popoverSideClass(side: PopoverSide): string {
  return side === "above"
    ? "bottom-[calc(100%+0.375rem)]"
    : "top-[calc(100%+0.375rem)]";
}
