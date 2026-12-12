import { useRef, useState, type FormEvent, type ReactNode } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { ApiError } from "../../api/client";
import { eventsApi } from "../../api/gateway";
import {
  CATEGORIES,
  CATEGORY_LABELS,
  type Category,
  type EventDto,
  type EventUpdateInput,
} from "../../api/types";
import { DialogShell } from "./DialogShell";
import { istLocalToUtc, utcToIstLocal } from "./istDateTime";
import { invalidateEventLists } from "./queries";

type EditDraft = {
  code: string;
  name: string;
  venue: string;
  category: Category;
  /** `datetime-local`, i.e. wall-clock time in IST with no offset. */
  startsAt: string;
  /** Rupees as typed; converted to integer paise on submit. */
  price: string;
  imageUrl: string;
};

/** The stored row as the form shows it: UTC instant back to an IST wall clock. */
function draftFrom(event: EventDto): EditDraft {
  return {
    code: event.code,
    name: event.name,
    venue: event.venue,
    category: event.category,
    startsAt: utcToIstLocal(event.startsAt),
    price: String(event.pricePaise / 100),
    imageUrl: event.imageUrl ?? "",
  };
}

/**
 * The wire shape of an edit: every editable field, rupees as integer paise and
 * the IST wall clock as a UTC instant. `seatsTotal` is absent by design — the
 * API refuses it and inventory grows through add-seats only (D13, PLAN §5.4).
 */
export function toUpdateInput(draft: EditDraft): EventUpdateInput {
  return {
    code: draft.code.trim(),
    name: draft.name.trim(),
    venue: draft.venue.trim(),
    category: draft.category,
    startsAt: istLocalToUtc(draft.startsAt),
    pricePaise: Math.round(Number(draft.price) * 100),
    imageUrl: draft.imageUrl.trim() || null,
  };
}

type EditFailure = { message: string; fields: Record<string, string> };

/**
 * The API speaks four refusals an organizer can act on. Only a 400 VALIDATION
 * carries copy written for this very form, so only that one's message and
 * fields are shown verbatim; every other failure is ours, because a 500's text
 * can name internals.
 */
export function describeEditFailure(failure: unknown): EditFailure {
  if (failure instanceof ApiError) {
    if (failure.code === "EVENT_CODE_TAKEN") {
      return { message: "That event code is already in use.", fields: {} };
    }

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

export type EditEventDialogProps = {
  event: EventDto;
  onClose: () => void;
  /** Called with the code the API echoed; the list closes and confirms. */
  onUpdated: (code: string) => void;
};

/**
 * `PUT /api/events/:id` (PLAN §5.4) behind a dialog. The form is prefilled from
 * the row, so saving a dialog nobody touched is a no-op edit rather than a
 * blank overwrite.
 */
export function EditEventDialog({ event, onClose, onUpdated }: EditEventDialogProps) {
  const queryClient = useQueryClient();
  const [draft, setDraft] = useState<EditDraft>(() => draftFrom(event));
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [pending, setPending] = useState(false);
  const firstFieldRef = useRef<HTMLInputElement>(null);

  function update<K extends keyof EditDraft>(key: K, value: EditDraft[K]): void {
    setDraft((current) => ({ ...current, [key]: value }));
  }

  async function onSubmit(submitEvent: FormEvent<HTMLFormElement>): Promise<void> {
    submitEvent.preventDefault();
    setError(null);
    setFieldErrors({});
    setPending(true);

    try {
      const updated = await eventsApi.update(event.id, toUpdateInput(draft));

      // The row is in both the organizer's list and the public catalogue.
      await invalidateEventLists(queryClient);
      onUpdated(updated.code);
    } catch (failure) {
      const described = describeEditFailure(failure);

      // A vanished event cannot be edited again; the list behind the dialog
      // must stop offering it.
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
    <DialogShell title="Edit event" initialFocusRef={firstFieldRef} onClose={onClose}>
      <form className="mt-6 space-y-4" onSubmit={(submitEvent) => void onSubmit(submitEvent)}>
        <div className="grid gap-4 sm:grid-cols-2">
          <EditField id="edit-code" label="Code" error={fieldErrors.code}>
            <input
              ref={firstFieldRef}
              id="edit-code"
              className="field"
              required
              autoComplete="off"
              value={draft.code}
              onChange={(changeEvent) => update("code", changeEvent.target.value)}
            />
          </EditField>

          <EditField id="edit-name" label="Name" error={fieldErrors.name}>
            <input
              id="edit-name"
              className="field"
              required
              value={draft.name}
              onChange={(changeEvent) => update("name", changeEvent.target.value)}
            />
          </EditField>

          <EditField id="edit-venue" label="Venue" error={fieldErrors.venue}>
            <input
              id="edit-venue"
              className="field"
              required
              value={draft.venue}
              onChange={(changeEvent) => update("venue", changeEvent.target.value)}
            />
          </EditField>

          <EditField id="edit-category" label="Category" error={fieldErrors.category}>
            <select
              id="edit-category"
              className="field"
              value={draft.category}
              onChange={(changeEvent) => update("category", changeEvent.target.value as Category)}
            >
              {CATEGORIES.map((category) => (
                <option key={category} value={category}>
                  {CATEGORY_LABELS[category]}
                </option>
              ))}
            </select>
          </EditField>

          <EditField id="edit-starts-at" label="Starts at (IST)" error={fieldErrors.startsAt}>
            <input
              id="edit-starts-at"
              type="datetime-local"
              className="field"
              required
              value={draft.startsAt}
              onChange={(changeEvent) => update("startsAt", changeEvent.target.value)}
            />
          </EditField>

          <EditField id="edit-price" label="Price per ticket (₹)" error={fieldErrors.pricePaise}>
            <input
              id="edit-price"
              type="number"
              className="field"
              required
              min="0"
              step="0.01"
              value={draft.price}
              onChange={(changeEvent) => update("price", changeEvent.target.value)}
            />
          </EditField>

          <EditField id="edit-image" label="Image URL (optional)" error={fieldErrors.imageUrl}>
            <input
              id="edit-image"
              type="url"
              className="field"
              placeholder="https://…"
              value={draft.imageUrl}
              onChange={(changeEvent) => update("imageUrl", changeEvent.target.value)}
            />
          </EditField>
        </div>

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
          Save changes
        </button>
      </form>
    </DialogShell>
  );
}

function EditField({
  id,
  label,
  error,
  children,
}: {
  id: string;
  label: string;
  error?: string | undefined;
  children: ReactNode;
}) {
  return (
    <div>
      <label htmlFor={id} className="mb-1 block text-sm font-medium">
        {label}
      </label>
      {children}
      {error !== undefined && <p className="mt-1 text-xs text-danger">{error}</p>}
    </div>
  );
}
