import { useLayoutEffect, useState, type RefObject } from "react";
import { placePopover, type PopoverSide } from "./popoverPlacement";

/** Breathing room between the popover and the window's edge, in px. */
const EDGE = 8;

/** Never shrink a popover below this, even in a tiny window. */
const MIN_HEIGHT = 160;

export type PopoverPlacement = {
  side: PopoverSide;
  /** The height the panel may use on its chosen side, so it can scroll. */
  maxHeight: number | undefined;
};

/**
 * Places an open popover: measures the trigger and the panel, asks
 * `placePopover` which side to use, and caps the panel to the room that side
 * actually has. Re-measures while open — the page scrolls under a fixed
 * trigger, and the dialog a field lives in can scroll too — so a panel that
 * was fine at open never gets stranded off-screen.
 *
 * Layout effect, not effect: the flip is applied before the first paint, so
 * the panel does not flash on the wrong side.
 */
export function usePopoverPlacement(
  triggerRef: RefObject<HTMLElement | null>,
  popoverRef: RefObject<HTMLElement | null>,
  open: boolean,
): PopoverPlacement {
  const [placement, setPlacement] = useState<PopoverPlacement>({
    side: "below",
    maxHeight: undefined,
  });

  useLayoutEffect(() => {
    if (!open) {
      return;
    }

    function place(): void {
      const trigger = triggerRef.current;
      const popover = popoverRef.current;
      if (trigger === null || popover === null) {
        return;
      }

      const rect = trigger.getBoundingClientRect();
      const height = popover.offsetHeight;
      const viewport = window.innerHeight;
      const side = placePopover(rect, height, viewport);
      const room = side === "above" ? rect.top - EDGE : viewport - rect.bottom - EDGE;
      // The cap keeps the panel inside the window on the side it opened on;
      // `overflow-y: auto` makes the rest reachable.
      const maxHeight = Math.max(
        MIN_HEIGHT,
        Math.min(viewport - 2 * EDGE, room),
      );

      setPlacement((current) =>
        current.side === side && current.maxHeight === maxHeight
          ? current
          : { side, maxHeight },
      );
    }

    place();
    // Capture: scroll events do not bubble, and the dialog panel can scroll.
    window.addEventListener("scroll", place, true);
    window.addEventListener("resize", place);

    return () => {
      window.removeEventListener("scroll", place, true);
      window.removeEventListener("resize", place);
    };
  }, [open, triggerRef, popoverRef]);

  return placement;
}
