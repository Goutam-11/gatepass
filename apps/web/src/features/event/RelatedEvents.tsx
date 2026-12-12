import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Link } from "react-router";
import { eventsApi } from "../../api/gateway";
import type { EventDto } from "../../api/types";
import { formatINR, formatISTDay, formatShortDate } from "../../lib/format";
import { placeholderClass } from "../../lib/placeholder";

/** How many events the rail suggests; the list call is the catalogue's own. */
const RELATED_LIMIT = 3;

/**
 * "More this season": the same `GET /api/events` list call the dashboard makes
 * (no new endpoint), minus the event being read, cut to three mini ticket
 * cards. One query, one skeleton row, nothing invented — the total comes from
 * the page meta so the "See all" count matches the catalogue.
 */
export function RelatedEvents({ current }: { current: EventDto }) {
  const query = useQuery({
    queryKey: ["events", "related"],
    queryFn: () => eventsApi.list({ pageSize: 6 }),
  });

  const others = (query.data?.data ?? [])
    .filter((event) => event.id !== current.id)
    .slice(0, RELATED_LIMIT);

  if (query.isError || (!query.isPending && others.length === 0)) {
    return null;
  }

  return (
    <section className="related" aria-labelledby="related-heading">
      <div className="related-head">
        <h3 id="related-heading">More this season</h3>
        {query.data === undefined ? null : (
          <Link to="/">{`See all ${query.data.meta.total} events →`}</Link>
        )}
      </div>

      {query.isPending ? (
        <ul className="mini-grid" aria-hidden="true">
          {[0, 1, 2].map((index) => (
            <li key={index} className="mini-card">
              <div className="skeleton aspect-video w-full rounded-none" />
              <div className="mini-body">
                <div className="skeleton h-3.5 w-3/4" />
                <div className="skeleton h-3 w-1/2" />
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <ul className="mini-grid">
          {others.map((event) => (
            <li key={event.id}>
              <Link to={`/events/${event.id}`} className="mini-card">
                <MiniArt event={event} />
                <div className="mini-body">
                  <h4>{event.name}</h4>
                  <p className="meta">
                    {`${formatShortDate(event.startsAt)} · ${formatINR(event.pricePaise)}`}
                  </p>
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function MiniArt({ event }: { event: EventDto }) {
  const [broken, setBroken] = useState(false);
  const showImage = event.imageUrl !== null && !broken;
  const [day, month] = formatISTDay(event.startsAt).split(" ");

  return (
    <div className={`ticket-art ${showImage ? "" : placeholderClass(event.category)}`}>
      {showImage ? (
        <img src={event.imageUrl ?? ""} alt="" onError={() => setBroken(true)} />
      ) : null}
      <span className="date-stamp">
        <b>{day}</b>
        <small>{month}</small>
      </span>
    </div>
  );
}
