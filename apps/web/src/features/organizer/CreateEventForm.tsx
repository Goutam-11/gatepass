import { useState, type FormEvent, type ReactNode } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { ApiError } from "../../api/client";
import { eventsApi } from "../../api/gateway";
import {
  CATEGORIES,
  CATEGORY_LABELS,
  type Category,
  type EventCreateInput,
  type EventDto,
} from "../../api/types";
import { istLocalToUtc } from "./istDateTime";
import { EVENTS_QUERY_KEY, MY_EVENTS_QUERY_KEY } from "./queries";

type Draft = {
  code: string;
  name: string;
  venue: string;
  category: Category;
  /** `datetime-local`, i.e. wall-clock time in IST with no offset. */
  startsAt: string;
  /** Rupees as typed; converted to integer paise on submit. */
  price: string;
  seatsTotal: string;
  imageUrl: string;
};

const EMPTY_DRAFT: Draft = {
  code: "",
  name: "",
  venue: "",
  category: "concert",
  startsAt: "",
  price: "",
  seatsTotal: "",
  imageUrl: "",
};

/** The API's field names, keyed by the form control that owns them. */
const FIELD_ERRORS = {
  code: "code",
  name: "name",
  venue: "venue",
  category: "category",
  startsAt: "startsAt",
  price: "pricePaise",
  seatsTotal: "seatsTotal",
  imageUrl: "imageUrl",
} as const;

/**
 * The two conversions the wire contract requires, kept pure so the form's
 * submit handler reads as the request it builds: rupees → integer paise (D13)
 * and IST wall clock → ISO-8601 UTC (D15). The API normalises the code itself.
 */
export function toCreateInput(draft: Draft): EventCreateInput {
  return {
    code: draft.code.trim(),
    name: draft.name.trim(),
    venue: draft.venue.trim(),
    category: draft.category,
    startsAt: istLocalToUtc(draft.startsAt),
    pricePaise: Math.round(Number(draft.price) * 100),
    seatsTotal: Number(draft.seatsTotal),
    imageUrl: draft.imageUrl.trim() || null,
  };
}

type CreateFailure = { message: string; fields: Record<string, string> };

/**
 * A 409 is the one race an organizer can cause and fix, so it earns the code's
 * own sentence; a 400 carries the API's per-field vocabulary and is rendered
 * beside the control that produced it. Everything else stays generic, because
 * a 500's message is not written for a customer.
 */
export function describeCreateFailure(failure: unknown): CreateFailure {
  if (failure instanceof ApiError) {
    if (failure.code === "EVENT_CODE_TAKEN") {
      return { message: "That event code is already in use.", fields: {} };
    }

    if (failure.status === 400 && failure.code === "VALIDATION") {
      return { message: failure.message, fields: failure.fields ?? {} };
    }
  }

  return { message: "Something went wrong. Try again.", fields: {} };
}

/**
 * The only write path in the Phase 7 organizer slice. Edit, add seats and
 * delete are Phase 8, so nothing here mutates an existing event.
 */
export function CreateEventForm() {
  const queryClient = useQueryClient();
  const [draft, setDraft] = useState<Draft>(EMPTY_DRAFT);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [createdCode, setCreatedCode] = useState<string | null>(null);

  function update<K extends keyof Draft>(key: K, value: Draft[K]): void {
    setDraft((current) => ({ ...current, [key]: value }));
  }

  async function onCreated(created: EventDto): Promise<void> {
    setDraft(EMPTY_DRAFT);
    setCreatedCode(created.code);

    // The new row belongs both to the organizer's own list and to the public
    // catalogue, so neither cache may keep serving the pre-create answer.
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: EVENTS_QUERY_KEY }),
      queryClient.invalidateQueries({ queryKey: MY_EVENTS_QUERY_KEY }),
    ]);
  }

  async function onSubmit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    setPending(true);
    setError(null);
    setCreatedCode(null);
    setFieldErrors({});

    try {
      await onCreated(await eventsApi.create(toCreateInput(draft)));
    } catch (failure) {
      const described = describeCreateFailure(failure);
      setError(described.message);
      setFieldErrors(described.fields);
    } finally {
      setPending(false);
    }
  }

  return (
    <form className="mt-4 space-y-4" onSubmit={(event) => void onSubmit(event)}>
      <div className="grid gap-4 sm:grid-cols-2">
        <EventField
          id="event-code"
          label="Code"
          hint="4–32 chars: A–Z, 0–9, -"
          error={fieldErrors[FIELD_ERRORS.code]}
        >
          <input
            id="event-code"
            className="field"
            required
            autoComplete="off"
            value={draft.code}
            onChange={(event) => update("code", event.target.value)}
          />
        </EventField>

        <EventField id="event-name" label="Name" error={fieldErrors[FIELD_ERRORS.name]}>
          <input
            id="event-name"
            className="field"
            required
            value={draft.name}
            onChange={(event) => update("name", event.target.value)}
          />
        </EventField>

        <EventField id="event-venue" label="Venue" error={fieldErrors[FIELD_ERRORS.venue]}>
          <input
            id="event-venue"
            className="field"
            required
            value={draft.venue}
            onChange={(event) => update("venue", event.target.value)}
          />
        </EventField>

        <EventField
          id="event-category"
          label="Category"
          error={fieldErrors[FIELD_ERRORS.category]}
        >
          <select
            id="event-category"
            className="field"
            value={draft.category}
            onChange={(event) => update("category", event.target.value as Category)}
          >
            {CATEGORIES.map((category) => (
              <option key={category} value={category}>
                {CATEGORY_LABELS[category]}
              </option>
            ))}
          </select>
        </EventField>

        <EventField
          id="event-starts-at"
          label="Starts at (IST)"
          error={fieldErrors[FIELD_ERRORS.startsAt]}
        >
          <input
            id="event-starts-at"
            type="datetime-local"
            className="field"
            required
            value={draft.startsAt}
            onChange={(event) => update("startsAt", event.target.value)}
          />
        </EventField>

        <EventField
          id="event-price"
          label="Price per ticket (₹)"
          error={fieldErrors[FIELD_ERRORS.price]}
        >
          <input
            id="event-price"
            type="number"
            className="field"
            required
            min="0"
            step="0.01"
            value={draft.price}
            onChange={(event) => update("price", event.target.value)}
          />
        </EventField>

        <EventField
          id="event-seats"
          label="Seats total"
          error={fieldErrors[FIELD_ERRORS.seatsTotal]}
        >
          <input
            id="event-seats"
            type="number"
            className="field"
            required
            min="1"
            step="1"
            value={draft.seatsTotal}
            onChange={(event) => update("seatsTotal", event.target.value)}
          />
        </EventField>

        <EventField
          id="event-image"
          label="Image URL (optional)"
          error={fieldErrors[FIELD_ERRORS.imageUrl]}
        >
          <input
            id="event-image"
            type="url"
            className="field"
            placeholder="https://…"
            value={draft.imageUrl}
            onChange={(event) => update("imageUrl", event.target.value)}
          />
        </EventField>
      </div>

      {error !== null && (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      )}

      {createdCode !== null && (
        <p role="status" className="text-sm font-medium text-success">
          Event created. {createdCode}
        </p>
      )}

      <button
        type="submit"
        className="btn bg-accent px-4 py-2.5 text-surface hover:bg-accent-strong"
        disabled={pending}
      >
        {pending ? "Creating event…" : "Create event"}
      </button>
    </form>
  );
}

/** One label/hint/error/control stack, so eight fields cannot drift apart. */
function EventField({
  id,
  label,
  hint,
  error,
  children,
}: {
  id: string;
  label: string;
  hint?: string | undefined;
  error?: string | undefined;
  children: ReactNode;
}) {
  return (
    <div>
      <label htmlFor={id} className="mb-1 block text-sm font-medium">
        {label}
      </label>
      {children}
      {hint !== undefined && <p className="mt-1 text-xs text-muted">{hint}</p>}
      {error !== undefined && <p className="mt-1 text-xs text-danger">{error}</p>}
    </div>
  );
}
