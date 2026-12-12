import { useState } from "react";
import type { EventDto } from "../../api/types";
import { formatISTDay } from "../../lib/format";
import { placeholderClass, placeholderLabel } from "../../lib/placeholder";

/**
 * D30: the image fills a fixed 16:9 box and the category placeholder fills the
 * same box, so a missing or broken URL never shows a broken-image icon and
 * never shifts the grid. The date badge sits on the artwork the way a ticket
 * is stamped on its sleeve (§7.1).
 */
export function EventImage({ event }: { event: EventDto }) {
  const [broken, setBroken] = useState(false);
  const showImage = event.imageUrl !== null && !broken;
  const [day, month] = formatISTDay(event.startsAt).split(" ");

  return (
    <div className="relative aspect-video w-full overflow-hidden bg-surface-2">
      {showImage ? (
        <>
          <img
            src={event.imageUrl ?? ""}
            alt=""
            onError={() => setBroken(true)}
            className="absolute inset-0 h-full w-full object-cover transition-transform duration-500 ease-[var(--ease-soft)] group-hover:scale-[1.035]"
          />
          <span className="absolute bottom-3 left-3 rounded bg-ink/65 px-2 py-1 text-[0.625rem] font-semibold tracking-[0.14em] text-canvas/95 uppercase backdrop-blur-sm">
            {placeholderLabel(event.category)}
          </span>
        </>
      ) : (
        <div className={`absolute inset-0 flex items-end p-3 ${placeholderClass(event.category)}`}>
          <span className="rounded bg-ink/60 px-2 py-1 text-[0.625rem] font-semibold tracking-[0.14em] text-canvas/95 uppercase">
            {placeholderLabel(event.category)}
          </span>
        </div>
      )}

      <span className="absolute top-3 right-3 grid min-w-11 place-items-center rounded-[0.625rem] border border-ink/10 bg-surface px-2 py-1.5 shadow-[0_6px_16px_-10px_rgb(22_33_31/0.7)]">
        <b className="font-display text-[1.1875rem] leading-none font-semibold tabular">{day}</b>
        <small className="mt-0.5 text-[0.53125rem] font-bold tracking-[0.14em] text-muted">
          {month}
        </small>
      </span>
    </div>
  );
}
