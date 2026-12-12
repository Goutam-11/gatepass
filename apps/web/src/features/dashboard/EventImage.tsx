import { useState } from "react";
import type { EventDto } from "../../api/types";
import { placeholderClass, placeholderLabel } from "../../lib/placeholder";

/**
 * D30: the image fills a fixed 16:9 box and the category placeholder fills the
 * same box, so a missing or broken URL never shows a broken-image icon and
 * never shifts the grid.
 */
export function EventImage({ event }: { event: EventDto }) {
  const [broken, setBroken] = useState(false);
  const showImage = event.imageUrl !== null && !broken;

  return (
    <div className="relative aspect-video w-full overflow-hidden bg-surface">
      {showImage ? (
        <img
          src={event.imageUrl ?? ""}
          alt=""
          onError={() => setBroken(true)}
          className="absolute inset-0 h-full w-full object-cover"
        />
      ) : (
        <div
          className={`absolute inset-0 flex items-center justify-center ${placeholderClass(event.category)}`}
        >
          <span className="text-xs font-semibold tracking-[0.3em] text-white/90 uppercase">
            {placeholderLabel(event.category)}
          </span>
        </div>
      )}
    </div>
  );
}
