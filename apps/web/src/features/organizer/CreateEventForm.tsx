import { useState, type FormEvent } from "react";
import { eventsApi } from "../../api/gateway";
import { CATEGORIES, CATEGORY_LABELS, type Category } from "../../api/types";
import { istLocalToUtc } from "./istDateTime";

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

/**
 * The only write path in the Phase 7 organizer slice. Two conversions happen
 * exactly once, here, so nothing downstream sees rupees or a zoneless clock:
 * rupees → integer paise (D13) and IST wall clock → ISO-8601 UTC (D15).
 */
export function CreateEventForm() {
  const [draft, setDraft] = useState<Draft>(EMPTY_DRAFT);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function update<K extends keyof Draft>(key: K, value: Draft[K]): void {
    setDraft((current) => ({ ...current, [key]: value }));
  }

  async function onSubmit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    setPending(true);
    setError(null);

    try {
      await eventsApi.create({
        code: draft.code.trim(),
        name: draft.name.trim(),
        venue: draft.venue.trim(),
        category: draft.category,
        startsAt: istLocalToUtc(draft.startsAt),
        pricePaise: Math.round(Number(draft.price) * 100),
        seatsTotal: Number(draft.seatsTotal),
        imageUrl: draft.imageUrl.trim() || null,
      });
    } catch {
      setError("Something went wrong. Try again.");
    } finally {
      setPending(false);
    }
  }

  return (
    <form className="mt-4 space-y-4" onSubmit={(event) => void onSubmit(event)}>
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="event-code" className="mb-1 block text-sm font-medium">
            Code
          </label>
          <input
            id="event-code"
            className="field"
            required
            autoComplete="off"
            value={draft.code}
            onChange={(event) => update("code", event.target.value)}
          />
          <p className="mt-1 text-xs text-muted">4–32 chars: A–Z, 0–9, -</p>
        </div>

        <div>
          <label htmlFor="event-name" className="mb-1 block text-sm font-medium">
            Name
          </label>
          <input
            id="event-name"
            className="field"
            required
            value={draft.name}
            onChange={(event) => update("name", event.target.value)}
          />
        </div>

        <div>
          <label htmlFor="event-venue" className="mb-1 block text-sm font-medium">
            Venue
          </label>
          <input
            id="event-venue"
            className="field"
            required
            value={draft.venue}
            onChange={(event) => update("venue", event.target.value)}
          />
        </div>

        <div>
          <label htmlFor="event-category" className="mb-1 block text-sm font-medium">
            Category
          </label>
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
        </div>

        <div>
          <label htmlFor="event-starts-at" className="mb-1 block text-sm font-medium">
            Starts at (IST)
          </label>
          <input
            id="event-starts-at"
            type="datetime-local"
            className="field"
            required
            value={draft.startsAt}
            onChange={(event) => update("startsAt", event.target.value)}
          />
        </div>

        <div>
          <label htmlFor="event-price" className="mb-1 block text-sm font-medium">
            Price per ticket (₹)
          </label>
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
        </div>

        <div>
          <label htmlFor="event-seats" className="mb-1 block text-sm font-medium">
            Seats total
          </label>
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
        </div>

        <div>
          <label htmlFor="event-image" className="mb-1 block text-sm font-medium">
            Image URL (optional)
          </label>
          <input
            id="event-image"
            type="url"
            className="field"
            placeholder="https://…"
            value={draft.imageUrl}
            onChange={(event) => update("imageUrl", event.target.value)}
          />
        </div>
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
        {pending ? "Creating event…" : "Create event"}
      </button>
    </form>
  );
}
