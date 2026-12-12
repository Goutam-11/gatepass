import { useState } from "react";
import type { EventDto } from "../../api/types";
import { formatISTDay } from "../../lib/format";
import { placeholderClass, placeholderLabel } from "../../lib/placeholder";

/**
 * D30: the artwork fills the ticket's fixed 16:9 sleeve and the category
 * placeholder fills the same box, so a missing or broken URL never shows a
 * broken-image icon and never shifts the grid. The day is stamped top-right
 * and the category is tagged bottom-left, the way a ticket is printed; a sold
 * out event gets the tilted stamp in the same ink as its blocked button.
 */
export function EventImage({ event }: { event: EventDto }) {
  const [broken, setBroken] = useState(false);
  const showImage = event.imageUrl !== null && !broken;
  const [day, month] = formatISTDay(event.startsAt).split(" ");
  const soldOut = event.seatsAvailable === 0;

  return (
    <div className="ticket-art">
      {showImage ? (
        <img
          src={event.imageUrl ?? ""}
          alt=""
          onError={() => setBroken(true)}
          className="object-cover"
        />
      ) : (
        <div
          aria-hidden="true"
          className={`absolute inset-0 ${placeholderClass(event.category)}`}
        />
      )}

      <span className="date-stamp">
        <b>{day}</b>
        <small>{month}</small>
      </span>

      <span className="cat-tag">{placeholderLabel(event.category)}</span>

      {soldOut ? <span className="ticket-stamp">Sold out</span> : null}
    </div>
  );
}
