import { useRef, useState, type FormEvent } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { ApiError } from "../../api/client";
import { eventsApi } from "../../api/gateway";
import {
  type Category,
  type EventDto,
  type EventUpdateInput,
} from "../../api/types";
import { DateTimeField } from "../../components/DateTimeField";
import { SelectField } from "../../components/SelectField";
import {
  GENERIC_FAILURE,
  isNotFound,
  sharedFailure,
  type ActionFailure,
} from "./actionFailures";
import { DialogShell } from "./DialogShell";
import { Field } from "./Field";
import { istLocalToUtc, utcToIstLocal } from "./istDateTime";
import { CATEGORY_CHOICES } from "./options";
import { firstInvalidControl, requiredFieldFailures } from "./requiredFields";
import { invalidateEventLists } from "./queries";

type EditDraft = {
  code: string;
  name: string;
  venue: string;
  category: Category;
  /** The IST wall clock the picker writes, e.g. `2027-05-14T19:00`. */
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
export type EditPayload = {
  code: string;
  name: string;
  venue: string;
  category: Category;
  startsAt: string;
  pricePaise: number;
  imageUrl: string | null;
};

export function toUpdateInput(draft: EditDraft): EditPayload {
  return {
    code: draft.code.trim(),
    name: draft.name.trim(),
    venue: draft.venue.trim(),
    category: draft.category,
    startsAt: draft.startsAt === "" ? "" : istLocalToUtc(draft.startsAt),
    pricePaise: Math.round(Number(draft.price) * 100),
    imageUrl: draft.imageUrl.trim() || null,
  };
}

/**
 * The PATCH a save actually sends: only the fields whose value differs from
 * the row. Two reasons it matters. An unchanged past `startsAt` would be
 * rejected by the API's future check (a name-only edit of a started event must
 * still work), and an instant the picker only knows to the minute must not be
 * "corrected" by a no-op save.
 */
export function toUpdatePatch(event: EventDto, draft: EditDraft): EventUpdateInput {
  const desired = toUpdateInput(draft);
  const patch: EventUpdateInput = {};

  if (desired.code !== event.code) patch.code = desired.code;
  if (desired.name !== event.name) patch.name = desired.name;
  if (desired.venue !== event.venue) patch.venue = desired.venue;
  if (desired.category !== event.category) patch.category = desired.category;
  if (draft.startsAt !== utcToIstLocal(event.startsAt)) patch.startsAt = desired.startsAt;
  if (desired.pricePaise !== event.pricePaise) patch.pricePaise = desired.pricePaise;
  if (desired.imageUrl !== event.imageUrl) patch.imageUrl = desired.imageUrl;

  return patch;
}

/**
 * The edit's own refusal is the taken code; the 400/403/404 answers are the
 * ones every console write shares.
 */
export function describeEditFailure(failure: unknown): ActionFailure {
  if (failure instanceof ApiError && failure.code === "EVENT_CODE_TAKEN") {
    return { message: "That event code is already in use.", fields: {} };
  }

  return sharedFailure(failure) ?? GENERIC_FAILURE;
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
  const patch = toUpdatePatch(event, draft);
  const hasChanges = Object.keys(patch).length > 0;

  function update<K extends keyof EditDraft>(key: K, value: EditDraft[K]): void {
    setDraft((current) => ({ ...current, [key]: value }));
  }

  async function onSubmit(submitEvent: FormEvent<HTMLFormElement>): Promise<void> {
    submitEvent.preventDefault();
    setError(null);

    // A cleared start date cannot be saved, and the form knows it already.
    // Hand it to the same `fieldErrors` slot the API's `fields` use, focus the
    // control, and save the round trip.
    const failures = requiredFieldFailures({
      startsAt: draft.startsAt,
      price: draft.price,
    });

    if (Object.keys(failures).length > 0) {
      setFieldErrors(failures);
      const id = firstInvalidControl(failures, {
        startsAt: "edit-starts-at",
        pricePaise: "edit-price",
      });
      if (id !== null) {
        document.getElementById(id)?.focus();
      }
      return;
    }

    setFieldErrors({});
    setPending(true);

    try {
      const updated = await eventsApi.update(event.id, patch);

      // The row is in both the organizer's list and the public catalogue.
      await invalidateEventLists(queryClient);
      onUpdated(updated.code);
    } catch (failure) {
      const described = describeEditFailure(failure);

      // A vanished event cannot be edited again; the list behind the dialog
      // must stop offering it.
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
    <DialogShell title="Edit event" initialFocusRef={firstFieldRef} onClose={onClose} busy={pending}>
      <form className="mt-6 space-y-4" onSubmit={(submitEvent) => void onSubmit(submitEvent)}>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field id="edit-code" label="Code" error={fieldErrors.code}>
            <input
              ref={firstFieldRef}
              id="edit-code"
              className="field"
              required
              autoComplete="off"
              value={draft.code}
              onChange={(changeEvent) => update("code", changeEvent.target.value)}
            />
          </Field>

          <Field id="edit-name" label="Name" error={fieldErrors.name}>
            <input
              id="edit-name"
              className="field"
              required
              value={draft.name}
              onChange={(changeEvent) => update("name", changeEvent.target.value)}
            />
          </Field>

          <Field id="edit-venue" label="Venue" error={fieldErrors.venue}>
            <input
              id="edit-venue"
              className="field"
              required
              value={draft.venue}
              onChange={(changeEvent) => update("venue", changeEvent.target.value)}
            />
          </Field>

          <Field id="edit-category" label="Category" error={fieldErrors.category}>
            <SelectField
              id="edit-category"
              label="Category"
              value={draft.category}
              options={CATEGORY_CHOICES}
              onChange={(category) => update("category", category as Category)}
            />
          </Field>

          <Field id="edit-starts-at" label="Starts at (IST)" error={fieldErrors.startsAt}>
            <DateTimeField
              id="edit-starts-at"
              label="Starts at (IST)"
              value={draft.startsAt}
              onChange={(startsAt) => update("startsAt", startsAt)}
            />
          </Field>

          <Field id="edit-price" label="Price per ticket (₹)" error={fieldErrors.pricePaise}>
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
          </Field>

          <Field id="edit-image" label="Image URL (optional)" error={fieldErrors.imageUrl}>
            <input
              id="edit-image"
              type="url"
              className="field"
              placeholder="https://…"
              value={draft.imageUrl}
              onChange={(changeEvent) => update("imageUrl", changeEvent.target.value)}
            />
          </Field>
        </div>

        {error !== null && (
          <p
            role="alert"
            className="rounded-[var(--radius-control)] bg-danger-soft px-3 py-2 text-[0.8125rem] leading-snug text-danger"
          >
            {error}
          </p>
        )}

        <div className="flex items-center justify-end gap-2 pt-1">
          <button
            type="submit"
            className="btn btn-primary min-h-[2.75rem] px-5"
            disabled={pending || !hasChanges}
          >
            Save changes
          </button>
        </div>
      </form>
    </DialogShell>
  );
}
