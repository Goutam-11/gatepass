import { useRef, useState, type FormEvent } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { ApiError } from "../../api/client";
import { eventsApi } from "../../api/gateway";
import type { EventDto } from "../../api/types";
import { DialogShell } from "./DialogShell";
import { Field } from "./Field";
import { invalidateEventLists } from "./queries";

/** PLAN §5.9: the API refuses more than 10 000 seats in one request. */
export const MAX_SEATS_PER_REQUEST = 10_000;

/** The default the API's own cap makes safe: a meaningful top-up, not a bulk load. */
const DEFAULT_SEATS = "10";

/** Our copy for a count the input alone cannot stop (jsdom, pasted values). */
const RANGE_COPY = "Enter a whole number between 1 and 10 000.";

/** `"25"` → 25; anything outside 1–10 000, or not an integer, → null. */
export function seatCount(value: string): number | null {
  const seats = Number(value);
  if (!Number.isInteger(seats) || seats < 1 || seats > MAX_SEATS_PER_REQUEST) {
    return null;
  }

  return seats;
}

type AddSeatsFailure = { message: string; fields: Record<string, string> };

/**
 * A 400 VALIDATION is written for this form and is shown verbatim; 403 and 404
 * get our sentences, and everything else stays generic.
 */
export function describeAddSeatsFailure(failure: unknown): AddSeatsFailure {
  if (failure instanceof ApiError) {
    if (failure.status === 400 && failure.code === "VALIDATION") {
      return { message: failure.message, fields: failure.fields ?? {} };
    }

    if (failure.status === 403) {
      return { message: "You don't manage this event.", fields: {} };
    }

    if (failure.status === 404) {
      return { message: "This event no longer exists.", fields: {} };
    }
  }

  return { message: "Something went wrong. Try again.", fields: {} };
}

export type AddSeatsDialogProps = {
  event: EventDto;
  onClose: () => void;
  /** Called with the code the API echoed; the list closes and confirms. */
  onAdded: (code: string) => void;
};

/**
 * `POST /api/events/:id/add-seats` (PLAN §5.9) behind a dialog. The request
 * asks how many seats to add, never how many the event should have: inventory
 * grows by an increment and the server owns the total.
 */
export function AddSeatsDialog({ event, onClose, onAdded }: AddSeatsDialogProps) {
  const queryClient = useQueryClient();
  const [seats, setSeats] = useState(DEFAULT_SEATS);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [pending, setPending] = useState(false);
  const seatsRef = useRef<HTMLInputElement>(null);

  async function onSubmit(submitEvent: FormEvent<HTMLFormElement>): Promise<void> {
    submitEvent.preventDefault();
    setError(null);
    setFieldErrors({});

    const count = seatCount(seats);
    if (count === null) {
      setError(RANGE_COPY);
      return;
    }

    setPending(true);
    try {
      const updated = await eventsApi.addSeats(event.id, count);
      await invalidateEventLists(queryClient);
      onAdded(updated.code);
    } catch (failure) {
      const described = describeAddSeatsFailure(failure);

      if (failure instanceof ApiError && failure.status === 404) {
        await invalidateEventLists(queryClient);
      }

      setError(described.message);
      setFieldErrors(described.fields);
    } finally {
      setPending(false);
    }
  }

  return (
    <DialogShell title="Add seats" initialFocusRef={seatsRef} onClose={onClose}>
      <form className="mt-6 space-y-4" onSubmit={(submitEvent) => void onSubmit(submitEvent)}>
        <Field id="add-seats-count" label="Seats to add" error={fieldErrors.seats}>
          <input
            ref={seatsRef}
            id="add-seats-count"
            type="number"
            className="field"
            required
            min="1"
            max={String(MAX_SEATS_PER_REQUEST)}
            step="1"
            value={seats}
            onChange={(changeEvent) => setSeats(changeEvent.target.value)}
          />
        </Field>

        {error !== null && (
          <p role="alert" className="text-sm text-danger">
            {error}
          </p>
        )}

        <button
          type="submit"
          className="btn bg-accent px-4 py-2.5 text-surface hover:bg-accent-strong"
          disabled={pending}
        >
          Add seats
        </button>
      </form>
    </DialogShell>
  );
}
