import { useEffect, useRef, useState, type FormEvent } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { ApiError } from "../../api/client";
import { eventsApi } from "../../api/gateway";
import { type Category, type EventCreateInput, type EventDto } from "../../api/types";
import { DateTimeField } from "../../components/DateTimeField";
import { SelectField } from "../../components/SelectField";
import { useGeo } from "../../lib/useGeo";
import { Field } from "./Field";
import { istLocalToUtc } from "./istDateTime";
import { CATEGORY_CHOICES } from "./options";
import { firstInvalidControl, requiredFieldFailures } from "./requiredFields";
import { invalidateEventLists } from "./queries";

type Draft = {
  code: string;
  name: string;
  venue: string;
  category: Category;
  /** The IST wall clock the picker writes, e.g. `2027-05-14T19:00`. */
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
    // An empty start stays empty: the API's VALIDATION reply lands under the
    // field, where the browser's "please fill out this field" used to.
    startsAt: draft.startsAt === "" ? "" : istLocalToUtc(draft.startsAt),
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
  const { city } = useGeo();
  const [draft, setDraft] = useState<Draft>(EMPTY_DRAFT);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [createdCode, setCreatedCode] = useState<string | null>(null);

  // The one venue the city filled in, and whether the organizer has touched
  // the field since: the hint belongs to the prefill, not to the field.
  const [venuePrefill, setVenuePrefill] = useState<string | null>(null);
  const venueTouched = useRef(false);

  // The city belongs to the request, not to this form: it fills a pristine
  // venue once. A late answer must not overwrite typing, and a venue the
  // organizer cleared stays cleared.
  useEffect(() => {
    if (city === null || venueTouched.current || venuePrefill !== null) {
      return;
    }
    if (draft.venue !== "") {
      return;
    }

    setVenuePrefill(city);
    setDraft((current) => (current.venue === "" ? { ...current, venue: city } : current));
  }, [city, draft.venue, venuePrefill]);

  function update<K extends keyof Draft>(key: K, value: Draft[K]): void {
    setDraft((current) => ({ ...current, [key]: value }));
  }

  function updateVenue(value: string): void {
    venueTouched.current = true;
    update("venue", value);
  }

  async function onCreated(created: EventDto): Promise<void> {
    setDraft(EMPTY_DRAFT);
    setCreatedCode(created.code);

    // The new row belongs both to the organizer's own list and to the public
    // catalogue, so neither cache may keep serving the pre-create answer.
    await invalidateEventLists(queryClient);
  }

  async function onSubmit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    setError(null);
    setCreatedCode(null);

    // The form knows these before the wire does: an unpicked start (the picker
    // has no native `required`) or an empty number a browser skipped. Report
    // them under the field, focus the first, and never leave the tab.
    const failures = requiredFieldFailures({
      startsAt: draft.startsAt,
      price: draft.price,
      seatsTotal: draft.seatsTotal,
    });

    if (Object.keys(failures).length > 0) {
      setFieldErrors(failures);
      const id = firstInvalidControl(failures, {
        startsAt: "event-starts-at",
        pricePaise: "event-price",
        seatsTotal: "event-seats",
      });
      if (id !== null) {
        document.getElementById(id)?.focus();
      }
      return;
    }

    setPending(true);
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
    <section id="new-event" className="create-card">
      <header>
        <h2 className="section-title">New event</h2>
        <p className="text-[0.75rem] text-muted">Goes on sale the moment you publish it.</p>
      </header>

      <form onSubmit={(event) => void onSubmit(event)}>
        <div className="form-grid">
          <Field
            id="event-code"
            label="Code"
            hint="4–32 chars: A–Z, 0–9, -"
            error={fieldErrors.code}
          >
            <input
              id="event-code"
              className="field"
              required
              autoComplete="off"
              value={draft.code}
              onChange={(event) => update("code", event.target.value)}
            />
          </Field>

          <Field id="event-name" label="Name" error={fieldErrors.name}>
            <input
              id="event-name"
              className="field"
              required
              value={draft.name}
              onChange={(event) => update("name", event.target.value)}
            />
          </Field>

          <Field
            id="event-venue"
            label="Venue"
            hint={
              venuePrefill !== null &&
              !venueTouched.current &&
              draft.venue === venuePrefill
                ? "From your location — edit freely."
                : undefined
            }
            error={fieldErrors.venue}
          >
            <input
              id="event-venue"
              className="field"
              required
              value={draft.venue}
              onChange={(event) => updateVenue(event.target.value)}
            />
          </Field>

          <Field id="event-category" label="Category" error={fieldErrors.category}>
            <SelectField
              id="event-category"
              label="Category"
              value={draft.category}
              options={CATEGORY_CHOICES}
              onChange={(category) => update("category", category as Category)}
            />
          </Field>

          <Field id="event-starts-at" label="Starts at (IST)" error={fieldErrors.startsAt}>
            <DateTimeField
              id="event-starts-at"
              label="Starts at (IST)"
              value={draft.startsAt}
              onChange={(startsAt) => update("startsAt", startsAt)}
            />
          </Field>

          <Field id="event-price" label="Price per ticket (₹)" error={fieldErrors.pricePaise}>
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
          </Field>

          <Field id="event-seats" label="Seats total" error={fieldErrors.seatsTotal}>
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
          </Field>

          <Field id="event-image" label="Image URL (optional)" error={fieldErrors.imageUrl}>
            <input
              id="event-image"
              type="url"
              className="field"
              placeholder="https://…"
              value={draft.imageUrl}
              onChange={(event) => update("imageUrl", event.target.value)}
            />
          </Field>
        </div>

        {error !== null && (
          <p
            role="alert"
            className="mt-4 rounded-[var(--radius-control)] bg-danger-soft px-3 py-2 text-[0.8125rem] leading-snug text-danger"
          >
            {error}
          </p>
        )}

        {createdCode !== null && (
          <p
            role="status"
            className="mt-4 rounded-[var(--radius-control)] bg-success-soft px-3 py-2 text-[0.8125rem] font-medium text-success"
          >
            Event created. {createdCode}
          </p>
        )}

        <div className="create-foot">
          <button type="submit" className="btn btn-primary min-h-[2.75rem] px-5" disabled={pending}>
            {pending ? "Creating event…" : "Create event"}
          </button>
        </div>
      </form>
    </section>
  );
}
