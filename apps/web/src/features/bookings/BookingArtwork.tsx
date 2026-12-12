import { useState } from "react";
import type { BookingEvent } from "../../api/types";
import { placeholderClass } from "../../lib/placeholder";

export type BookingArtworkProps = {
  event: BookingEvent;
  /** The frame's shape: `aspect-video w-full` in the panel, a square in a chip. */
  className?: string;
};

/**
 * One artwork policy for a booking's event: the photograph when the URL loads,
 * otherwise the deterministic category stand-in from D30 (and the same stand-in
 * for a URL that breaks after paint). No broken-image icon ever appears in the
 * calendar's chips or its panel.
 */
export function BookingArtwork({ event, className = "" }: BookingArtworkProps) {
  const [broken, setBroken] = useState(false);
  const showImage = event.imageUrl !== null && !broken;

  return (
    <div className={`overflow-hidden bg-surface-2 ${className}`}>
      {showImage ? (
        <img
          src={event.imageUrl ?? ""}
          alt=""
          onError={() => setBroken(true)}
          className="h-full w-full object-cover"
        />
      ) : (
        <div aria-hidden="true" className={`h-full w-full ${placeholderClass(event.category)}`} />
      )}
    </div>
  );
}
