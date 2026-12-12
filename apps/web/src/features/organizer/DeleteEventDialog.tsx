import { useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { ApiError } from "../../api/client";
import { eventsApi } from "../../api/gateway";
import type { EventDto } from "../../api/types";
import { GENERIC_FAILURE, isNotFound, sharedFailure } from "./actionFailures";
import { DialogShell } from "./DialogShell";
import { invalidateEventLists } from "./queries";

/** D31: the database refuses to delete an event that any booking references. */
const BOOKED_COPY = "This event has bookings and cannot be deleted.";

export type DeleteEventDialogProps = {
  event: EventDto;
  onClose: () => void;
  /** Called with the code of the event that is gone; a 404 counts as gone. */
  onDeleted: (code: string) => void;
};

/**
 * `DELETE /api/events/:id` behind a confirmation (D31). The delete is not
 * offered as a one-click action: it is the only irreversible write in the
 * console, and the API can still refuse it for a booked event.
 */
export function DeleteEventDialog({ event, onClose, onDeleted }: DeleteEventDialogProps) {
  const queryClient = useQueryClient();
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const keepRef = useRef<HTMLButtonElement>(null);

  async function handleDelete(): Promise<void> {
    setError(null);
    setPending(true);

    try {
      await eventsApi.remove(event.id);
      await invalidateEventLists(queryClient);
      onDeleted(event.code);
    } catch (failure) {
      // A row the server no longer has is not a failure the organizer can act
      // on: it is the delete they asked for, already done.
      if (isNotFound(failure)) {
        await invalidateEventLists(queryClient);
        onDeleted(event.code);
        return;
      }

      if (failure instanceof ApiError && failure.code === "EVENT_HAS_BOOKINGS") {
        setError(BOOKED_COPY);
        return;
      }

      setError((sharedFailure(failure) ?? GENERIC_FAILURE).message);
    } finally {
      setPending(false);
    }
  }

  return (
    <DialogShell title="Delete event" initialFocusRef={keepRef} onClose={onClose} busy={pending}>
      <p className="mt-4 text-sm text-muted">
        Delete {event.name}? This cannot be undone.
      </p>

      {error !== null && (
        <p role="alert" className="mt-4 text-sm text-danger">
          {error}
        </p>
      )}

      <div className="mt-6 flex flex-wrap gap-3">
        <button
          ref={keepRef}
          type="button"
          onClick={onClose}
          disabled={pending}
          className="btn border border-line px-3 py-2 hover:bg-canvas"
        >
          Keep event
        </button>

        <button
          type="button"
          onClick={() => void handleDelete()}
          disabled={pending}
          className="btn bg-danger px-3 py-2 text-surface hover:bg-danger/90"
        >
          Delete event
        </button>
      </div>
    </DialogShell>
  );
}
