import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { eventsApi } from "../../api/gateway";
import type { EventDto } from "../../api/types";
import { formatINR, formatIST } from "../../lib/format";
import { AddSeatsDialog } from "./AddSeatsDialog";
import { DeleteEventDialog } from "./DeleteEventDialog";
import { EditEventDialog } from "./EditEventDialog";
import { MY_EVENTS_QUERY_KEY } from "./queries";

/** At most one dialog is open; the kind decides which body renders. */
type ConsoleDialog =
  | { kind: "edit"; event: EventDto }
  | { kind: "add-seats"; event: EventDto }
  | { kind: "delete"; event: EventDto };

/** The API caps `pageSize` at 48, so one request is the whole personal list. */
const PAGE_SIZE = 48;

/** Three rows is enough to read as "content is coming" without a layout jump. */
const SKELETON_ROWS = [0, 1, 2];

/** §7.4's table, in one place so the header and the cells cannot disagree. */
const COLUMNS = ["Code", "Name", "Date", "Seats", "Price", "Actions"] as const;

/** The three row actions share one shape; only the destructive one adds ink. */
const ACTION = "btn border border-line px-3 py-1.5 hover:bg-canvas";

/**
 * `GET /api/events/mine` (PLAN §7.4): the caller's events, past included, as
 * the console table. Each row carries the three Phase 8 actions; the dialogs
 * they open live beside this list and only one can be open at a time.
 */
export function OrganizerEventList() {
  const [dialog, setDialog] = useState<ConsoleDialog | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const query = useQuery({
    queryKey: MY_EVENTS_QUERY_KEY,
    queryFn: () => eventsApi.mine({ pageSize: PAGE_SIZE }),
  });

  // A new action starts with a clean slate: the last write's confirmation must
  // not sit above a dialog the organizer is currently working in.
  useEffect(() => {
    if (dialog !== null) {
      setFeedback(null);
    }
  }, [dialog]);

  /** Close the dialog and say what the write did, in the console's one voice. */
  function finish(verb: string): (code: string) => void {
    return (code) => {
      setDialog(null);
      setFeedback(`${verb} ${code}`);
    };
  }

  // The confirmation of a write sits above whichever state the list is in: a
  // delete can empty the list, and the organizer still needs to be told.
  const body = query.isPending ? (
    <LoadingRows />
  ) : query.isError ? (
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
  ) : query.data.data.length === 0 ? (
    <p className="mt-4 text-sm text-muted">No events yet.</p>
  ) : (
    <div className="mt-4 overflow-x-auto rounded-card border border-line bg-surface">
      <table className="w-full text-left text-sm">
        <thead className="border-b border-line text-xs tracking-wide text-muted">
          <tr>
            {COLUMNS.map((column) => (
              <th key={column} scope="col" className="whitespace-nowrap px-4 py-3 font-medium">
                {column}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-line">
          {query.data.data.map((event) => (
            <EventRow
              key={event.id}
              event={event}
              onEdit={() => setDialog({ kind: "edit", event })}
              onAddSeats={() => setDialog({ kind: "add-seats", event })}
              onDelete={() => setDialog({ kind: "delete", event })}
            />
          ))}
        </tbody>
      </table>
    </div>
  );

  return (
    <>
      {feedback !== null && (
        <p role="status" className="mt-4 text-sm font-medium text-success">
          {feedback}
        </p>
      )}

      {body}

      {dialog?.kind === "edit" && (
        <EditEventDialog
          event={dialog.event}
          onClose={() => setDialog(null)}
          onUpdated={finish("Event updated.")}
        />
      )}

      {dialog?.kind === "add-seats" && (
        <AddSeatsDialog
          event={dialog.event}
          onClose={() => setDialog(null)}
          onAdded={finish("Seats added.")}
        />
      )}

      {dialog?.kind === "delete" && (
        <DeleteEventDialog
          event={dialog.event}
          onClose={() => setDialog(null)}
          onDeleted={finish("Event deleted.")}
        />
      )}
    </>
  );
}

function EventRow({
  event,
  onEdit,
  onAddSeats,
  onDelete,
}: {
  event: EventDto;
  onEdit: () => void;
  onAddSeats: () => void;
  onDelete: () => void;
}) {
  return (
    <tr>
      <td className="whitespace-nowrap px-4 py-3">
        <span className="rounded bg-accent-soft px-2 py-0.5 text-xs font-semibold tracking-wide text-accent">
          {event.code}
        </span>
      </td>
      <td className="px-4 py-3 font-medium">{event.name}</td>
      <td className="whitespace-nowrap px-4 py-3 text-muted">{formatIST(event.startsAt)}</td>
      <td className="whitespace-nowrap px-4 py-3 text-muted">
        seats {event.seatsAvailable}/{event.seatsTotal}
      </td>
      <td className="whitespace-nowrap px-4 py-3 text-muted">
        {formatINR(event.pricePaise)}
      </td>
      <td className="whitespace-nowrap px-4 py-3">
        <div className="flex gap-2">
          <button
            type="button"
            aria-label={`Edit ${event.code}`}
            className={ACTION}
            onClick={onEdit}
          >
            Edit
          </button>
          <button
            type="button"
            aria-label={`Add seats ${event.code}`}
            className={ACTION}
            onClick={onAddSeats}
          >
            Add seats
          </button>
          <button
            type="button"
            aria-label={`Delete ${event.code}`}
            className={`${ACTION} text-danger`}
            onClick={onDelete}
          >
            Delete
          </button>
        </div>
      </td>
    </tr>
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
