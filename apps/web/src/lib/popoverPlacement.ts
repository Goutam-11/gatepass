/** The side of its trigger a popover opens on. */
export type PopoverSide = "above" | "below";

/** The slice of a DOMRect the placement needs. */
export type TriggerRect = {
  top: number;
  bottom: number;
};

/** The distance between the trigger and the panel it opens, in px. */
export const POPOVER_GAP = 6;

/**
 * Which side of the trigger a popover opens on. Below is the default (a
 * popover should read like it belongs to the control); it flips above only
 * when the panel cannot fit under the trigger, and when neither side fits it
 * takes the roomier one — the panel then caps its own height and scrolls, so
 * it is never stranded past the window.
 */
export function placePopover(
  trigger: TriggerRect,
  popoverHeight: number,
  viewportHeight: number,
  gap: number = POPOVER_GAP,
): PopoverSide {
  const below = viewportHeight - trigger.bottom - gap;
  if (below >= popoverHeight) {
    return "below";
  }

  const above = trigger.top - gap;
  if (above >= popoverHeight) {
    return "above";
  }

  // Neither fits: pick the larger hole, preferring below on a tie.
  return above > below ? "above" : "below";
}
