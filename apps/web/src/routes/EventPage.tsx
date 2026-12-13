import { useQuery } from "@tanstack/react-query";
import { Link, useParams } from "react-router";
import { ApiError } from "../api/client";
import { eventsApi } from "../api/gateway";
import { ChevronLeftIcon } from "../components/icons";
import { eventRouteMeta } from "../lib/eventSeo";
import { useDocumentMeta } from "../lib/useDocumentMeta";
import { BookingPanel } from "../features/event/BookingPanel";
import { EventMain } from "../features/event/EventMain";
import { EventPageSkeleton } from "../features/event/EventPageSkeleton";
import { EventSide } from "../features/event/EventSide";
import { RelatedEvents } from "../features/event/RelatedEvents";

/**
 * The public event page (frame 02): the photograph and the facts on the left,
 * the booking rail on the right, "More this season" underneath.
 *
 * One read, `GET /api/events/:id` (D32) — the page never pages the catalogue to
 * find an event. A 404 is an answer, not a transient failure, so it renders the
 * not-found card with no retry; every other failure is retryable.
 */
export function EventPage() {
  const { id } = useParams<{ id: string }>();
  const eventQuery = useQuery({
    queryKey: ["event", id],
    queryFn: () => eventsApi.get(id ?? ""),
    enabled: typeof id === "string" && id.length > 0,
  });

  // The detail page's head is the event's own facts. While the read is in
  // flight there is nothing honest to say yet, so the title is neutral and the
  // JSON-LD is absent; when it lands, the hook replaces both.
  const data = eventQuery.data;
  useDocumentMeta(
    data === undefined
      ? {
          title: "Event · Gatepass",
          description: "Event details, venue and tickets on Gatepass.",
          path: `/events/${id ?? ""}`,
          type: "website",
        }
      : eventRouteMeta(data, new Date()),
  );

  if (eventQuery.isPending) {
    return <EventPageSkeleton />;
  }

  if (eventQuery.isError) {
    const notFound =
      eventQuery.error instanceof ApiError && eventQuery.error.status === 404;

    return notFound ? (
      <EventNotFound />
    ) : (
      <EventError onRetry={() => void eventQuery.refetch()} />
    );
  }

  const event = eventQuery.data;

  return (
    <section className="page">
      <Link to="/" className="back-link">
        <ChevronLeftIcon />
        All events
      </Link>

      <article className="event-grid">
        <div className="event-main">
          <EventMain event={event} />
        </div>

        <div className="event-side">
          <BookingPanel event={event} />
          <EventSide event={event} />
        </div>
      </article>

      <RelatedEvents current={event} />
    </section>
  );
}

function EventNotFound() {
  return (
    <div className="page">
      <div className="card mt-6 overflow-hidden">
        <div aria-hidden="true" className="quilt-strip opacity-60" />
        <div className="flex flex-col items-center gap-3 px-6 py-14 text-center">
          <p className="eyebrow">Not found</p>
          <h1 className="card-title text-ink">This event does not exist.</h1>
          <p className="max-w-sm text-[0.8125rem] leading-relaxed text-muted">
            The link may be old, or the event was removed. The rest of the season is
            still on sale.
          </p>
          <Link to="/" className="btn btn-primary btn-sm mt-1">
            Back to events
          </Link>
        </div>
      </div>
    </div>
  );
}

function EventError({ onRetry }: { onRetry(): void }) {
  return (
    <div className="page">
      <div className="card mt-6 overflow-hidden border-danger/25">
        <div className="flex flex-col items-center gap-3 px-6 py-14 text-center">
          <p className="card-title text-ink">We couldn&apos;t load this event.</p>
          <p className="max-w-sm text-[0.8125rem] leading-relaxed text-muted">
            The event didn&apos;t come back. Retrying is safe — nothing was booked.
          </p>
          <div className="mt-1 flex flex-wrap items-center justify-center gap-2">
            <button type="button" onClick={onRetry} className="btn btn-primary btn-sm">
              Retry
            </button>
            <Link to="/" className="btn btn-ghost btn-sm">
              Back to events
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
