import { useRef, useState, type FormEvent } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { eventsApi } from "../../api/gateway";
import type { EventDto } from "../../api/types";
import {
  GENERIC_FAILURE,
  isNotFound,
  sharedFailure,
  type ActionFailure,
} from "./actionFailures";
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

/** Add-seats has no refusal of its own: the shared 400/403/404 answers cover it. */
export function describeAddSeatsFailure(failure: unknown): ActionFailure {
  return sharedFailure(failure) ?? GENERIC_FAILURE;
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

      if (isNotFound(failure)) {
        await invalidateEventLists(queryClient);
      }

      setError(described.message);
      setFieldErrors(described.fields);
    } finally {
      setPending(false);
    }
  }

  return (
    <DialogShell title="Add seats" initialFocusRef={seatsRef} onClose={onClose} busy={pending}>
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
          <p
            role="alert"
            className="rounded-[var(--radius-control)] bg-danger-soft px-3 py-2 text-[0.8125rem] leading-snug text-danger"
          >
            {error}
          </p>
        )}

        <button type="submit" className="btn btn-primary min-h-[2.75rem] px-5" disabled={pending}>
          Add seats
        </button>
      </form>
    </DialogShell>
  );
}
