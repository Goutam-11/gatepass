import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { eventsApi } from "../../api/gateway";
import type { EventDto } from "../../api/types";
import { CheckIcon } from "../../components/icons";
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
    <div className="card mt-3 flex flex-col items-center gap-3 px-6 py-10 text-center">
      <p role="alert" className="card-title text-ink">
        Something went wrong.
      </p>
      <p className="max-w-sm text-[0.8125rem] text-muted">
        Your events didn&apos;t come back. Retrying is safe — nothing was changed.
      </p>
      <button type="button" className="btn btn-primary btn-sm" onClick={() => void query.refetch()}>
        Retry
      </button>
    </div>
  ) : query.data.data.length === 0 ? (
    <div className="card mt-3 flex flex-col items-center gap-2 px-6 py-12 text-center">
      <p className="card-title text-ink">No events yet.</p>
      <p className="text-[0.8125rem] text-muted">
        Publish your first event above — it appears here the moment it is created.
      </p>
    </div>
  ) : (
    <div className="mt-3 overflow-x-auto rounded-card border border-line bg-surface">
      <table className="w-full min-w-[54rem] text-left text-[0.8125rem]">
        <thead className="border-b border-line bg-surface-2">
          <tr>
            {COLUMNS.map((column) => (
              <th
                key={column}
                scope="col"
                className="eyebrow whitespace-nowrap px-4 py-2.5 text-left"
              >
                {column}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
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
        <p
          role="status"
          className="mt-3 flex items-center gap-2 rounded-[var(--radius-control)] bg-success-soft px-3 py-2 text-[0.8125rem] font-medium text-success"
        >
          <CheckIcon className="size-4 shrink-0" />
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
  const soldOut = event.seatsAvailable === 0;
  const fill = event.seatsTotal === 0 ? 0 : Math.round((event.seatsAvailable / event.seatsTotal) * 100);

  return (
    <tr className="border-t border-line transition-colors first:border-t-0 hover:bg-surface-2/50">
      <td className="whitespace-nowrap px-4 py-3">
        <span className="rounded bg-surface-2 px-1.5 py-0.5 text-[0.6875rem] font-semibold tracking-[0.04em] text-ink-2 tabular">
          {event.code}
        </span>
      </td>
      <td className="px-4 py-3 font-medium text-ink">{event.name}</td>
      <td className="whitespace-nowrap px-4 py-3 text-muted tabular">
        {formatIST(event.startsAt)}
      </td>
      <td className="whitespace-nowrap px-4 py-3">
        <div className="flex items-center gap-2">
          <span
            aria-hidden="true"
            className="h-1 w-9 shrink-0 overflow-hidden rounded-full bg-line"
          >
            <span
              className={`block h-full rounded-full ${soldOut ? "bg-danger" : "bg-teal"}`}
              style={{ width: `${fill}%` }}
            />
          </span>
          <span className={`tabular ${soldOut ? "font-semibold text-danger" : "text-muted"}`}>
            {`seats ${event.seatsAvailable}/${event.seatsTotal}`}
          </span>
        </div>
      </td>
      <td className="whitespace-nowrap px-4 py-3 text-muted tabular">
        {formatINR(event.pricePaise)}
      </td>
      <td className="whitespace-nowrap px-4 py-3">
        <div className="flex justify-end gap-1.5">
          <button
            type="button"
            aria-label={`Edit ${event.code}`}
            className="btn btn-ghost btn-xs"
            onClick={onEdit}
          >
            Edit
          </button>
          <button
            type="button"
            aria-label={`Add seats ${event.code}`}
            className="btn btn-ghost btn-xs"
            onClick={onAddSeats}
          >
            Add seats
          </button>
          <button
            type="button"
            aria-label={`Delete ${event.code}`}
            className="btn btn-danger btn-xs"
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
    <div className="mt-3 space-y-1.5" aria-busy="true">
      <p role="status" className="sr-only">
        Loading events…
      </p>
      {SKELETON_ROWS.map((index) => (
        <div key={index} className="skeleton h-14 rounded-[var(--radius-panel)]" />
      ))}
    </div>
  );
}
