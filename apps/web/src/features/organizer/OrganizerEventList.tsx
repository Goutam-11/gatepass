import { useQuery } from "@tanstack/react-query";
import { eventsApi } from "../../api/gateway";
import type { EventDto } from "../../api/types";
import { formatINR, formatIST } from "../../lib/format";
import { MY_EVENTS_QUERY_KEY } from "./queries";

/** The API caps `pageSize` at 48, so one request is the whole personal list. */
const PAGE_SIZE = 48;

/** Three rows is enough to read as "content is coming" without a layout jump. */
const SKELETON_ROWS = [0, 1, 2];

/**
 * `GET /api/events/mine` — the caller's events, past included, read-only by
 * design: edit, add seats and delete are Phase 8 (PLAN §7.4).
 */
export function OrganizerEventList() {
  const query = useQuery({
    queryKey: MY_EVENTS_QUERY_KEY,
    queryFn: () => eventsApi.mine({ pageSize: PAGE_SIZE }),
  });

  if (query.isPending) {
    return <LoadingRows />;
  }

  if (query.isError) {
    return (
      <div className="mt-4 space-y-2">
        <p role="alert" className="text-sm text-danger">
          Something went wrong.
        </p>
        <button
          type="button"
          className="btn border border-line px-3 py-1.5 hover:bg-canvas"
          onClick={() => void query.refetch()}
        >
          Retry
        </button>
      </div>
    );
  }

  if (query.data.data.length === 0) {
    return <p className="mt-4 text-sm text-muted">No events yet.</p>;
  }

  return (
    <ul className="mt-4 space-y-2">
      {query.data.data.map((event) => (
        <EventRow key={event.id} event={event} />
      ))}
    </ul>
  );
}

function EventRow({ event }: { event: EventDto }) {
  return (
    <li className="rounded-card border border-line bg-surface p-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <div className="flex items-baseline gap-2">
          <span className="rounded bg-accent-soft px-2 py-0.5 text-xs font-semibold tracking-wide text-accent">
            {event.code}
          </span>
          <span className="font-medium">{event.name}</span>
        </div>
        <span className="text-sm text-muted">{formatINR(event.pricePaise)}</span>
      </div>
      <p className="mt-1 text-sm text-muted">
        {formatIST(event.startsAt)} · seats {event.seatsAvailable}/{event.seatsTotal}
      </p>
    </li>
  );
}

function LoadingRows() {
  return (
    <div className="mt-4 space-y-2" aria-busy="true">
      <p role="status" className="sr-only">
        Loading events…
      </p>
      {SKELETON_ROWS.map((index) => (
        <div key={index} className="h-16 animate-pulse rounded-card bg-line/60" />
      ))}
    </div>
  );
}
