import { useEffect, useState, type CSSProperties } from "react";
import type { Category, EventDto } from "../../api/types";
import { FilterMenu, type FilterMenuOption } from "../../components/FilterMenu";
import { CheckIcon, SearchIcon } from "../../components/icons";
import { formatINR, formatIST } from "../../lib/format";
import { AddSeatsDialog } from "./AddSeatsDialog";
import { DeleteEventDialog } from "./DeleteEventDialog";
import { EditEventDialog } from "./EditEventDialog";
import { CATEGORY_FILTER_OPTIONS } from "./options";
import { useMyEvents } from "./queries";

/** At most one dialog is open; the kind decides which body renders. */
type ConsoleDialog =
  | { kind: "edit"; event: EventDto }
  | { kind: "add-seats"; event: EventDto }
  | { kind: "delete"; event: EventDto };

/** Three rows is enough to read as "content is coming" without a layout jump. */
const SKELETON_ROWS = [0, 1, 2];

/**
 * §7.4's table, in one place so the header and the cells cannot disagree. The
 * width hints keep the columns legible inside the scroll card instead of
 * letting a long code or venue starve the name column on a phone.
 *
 * `Organizer` exists only for an ADMIN, whose `/mine` is the whole platform:
 * the owner is a fact about the row that an organizer already knows.
 */
const COLUMNS = {
  code: { label: "Code", width: "w-[11rem]" },
  name: { label: "Name", width: "w-[12.5rem]" },
  organizer: { label: "Organizer", width: "w-[11rem]" },
  date: { label: "Date", width: "w-[6rem]" },
  seats: { label: "Seats", width: "w-[11rem]" },
  price: { label: "Price", width: "w-[4.5rem]" },
  actions: { label: "Actions", width: "w-[9.5rem]" },
} as const;

function columnsFor(admin: boolean) {
  const { code, name, organizer, date, seats, price, actions } = COLUMNS;

  return admin
    ? [code, name, organizer, date, seats, price, actions]
    : [code, name, date, seats, price, actions];
}

type CategoryFilter = Category | "all";
type StatusFilter = "all" | "on-sale" | "sold-out";

/** The whole filter state of the console bar: one object, one reset. */
type ConsoleFilters = {
  q: string;
  category: CategoryFilter;
  status: StatusFilter;
};

const NO_FILTERS: ConsoleFilters = { q: "", category: "all", status: "all" };

/**
 * The two chips' options, named here once so the trigger, the listbox and the
 * filter's own vocabulary cannot drift apart. `all` never crosses the wire —
 * filtering is local — it only means "this chip adds nothing".
 */
const STATUS_OPTIONS: readonly FilterMenuOption[] = [
  { value: "all", label: "All statuses" },
  { value: "on-sale", label: "On sale" },
  { value: "sold-out", label: "Sold out" },
];

/** `"  Neon "` → `"neon"`; an empty needle is "the search adds nothing". */
function needleOf(q: string): string {
  return q.trim().toLowerCase();
}

/**
 * The frame's filter is client-side: the page is already the organizer's
 * whole list (48 is the API's cap), so narrowing it must not cost a request
 * per keystroke. Name and code are both searchable because the table shows
 * both, and the venue is deliberately not — the placeholder promises two
 * fields.
 */
function matchesFilters(event: EventDto, filters: ConsoleFilters): boolean {
  const needle = needleOf(filters.q);
  const matchesText =
    needle === "" ||
    event.name.toLowerCase().includes(needle) ||
    event.code.toLowerCase().includes(needle);
  const matchesCategory = filters.category === "all" || event.category === filters.category;
  const matchesStatus =
    filters.status === "all" ||
    (filters.status === "sold-out"
      ? event.seatsAvailable === 0
      : event.seatsAvailable > 0);

  return matchesText && matchesCategory && matchesStatus;
}

/**
 * `GET /api/events/mine` (PLAN §7.4): the caller's events, past included, as
 * frame 04's filterable table. Each row carries the three Phase 8 actions; the
 * dialogs they open live beside this list and only one can be open at a time.
 */
export function OrganizerEventList({ admin = false }: { admin?: boolean }) {
  const query = useMyEvents();
  const [dialog, setDialog] = useState<ConsoleDialog | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [filters, setFilters] = useState<ConsoleFilters>(NO_FILTERS);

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

  const events = query.data?.data ?? [];
  const visible = events.filter((event) => matchesFilters(event, filters));

  // The confirmation of a write sits above whichever state the list is in: a
  // delete can empty the list, and the organizer still needs to be told.
  const body = query.isPending ? (
    <LoadingRows />
  ) : query.isError ? (
    <ErrorCard onRetry={() => void query.refetch()} />
  ) : events.length === 0 ? (
    <NoEventsYet admin={admin} />
  ) : (
    <>
      <ConsoleBar filters={filters} onChange={setFilters} />

      {visible.length === 0 ? (
        <NoMatches onClear={() => setFilters(NO_FILTERS)} />
      ) : (
        <EventTable
          admin={admin}
          events={visible}
          onEdit={(event) => setDialog({ kind: "edit", event })}
          onAddSeats={(event) => setDialog({ kind: "add-seats", event })}
          onDelete={(event) => setDialog({ kind: "delete", event })}
        />
      )}
    </>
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

/** Frame 04's search-and-select strip: one text field, two narrowing selects. */
function ConsoleBar({
  filters,
  onChange,
}: {
  filters: ConsoleFilters;
  onChange: (filters: ConsoleFilters) => void;
}) {
  return (
    <div className="console-bar items-center">
      <label className="search">
        <SearchIcon />
        <input
          type="search"
          value={filters.q}
          onChange={(event) => onChange({ ...filters, q: event.target.value })}
          placeholder="Find an event by name or code…"
          aria-label="Find an event"
        />
      </label>

      <FilterMenu
        label="Filter by category"
        value={filters.category}
        options={CATEGORY_FILTER_OPTIONS}
        onChange={(value) => onChange({ ...filters, category: value as CategoryFilter })}
      />

      <FilterMenu
        label="Filter by status"
        value={filters.status}
        options={STATUS_OPTIONS}
        onChange={(value) => onChange({ ...filters, status: value as StatusFilter })}
      />
    </div>
  );
}

function EventTable({
  admin,
  events,
  onEdit,
  onAddSeats,
  onDelete,
}: {
  admin: boolean;
  events: readonly EventDto[];
  onEdit: (event: EventDto) => void;
  onAddSeats: (event: EventDto) => void;
  onDelete: (event: EventDto) => void;
}) {
  // The scroll container is this div itself: the table must stay scrollable
  // inside the card without the page growing a second scrollbar.
  return (
    <div className="table-card overflow-x-auto">
      <table className="ev-table min-w-[65.5rem] table-fixed">
        <caption className="sr-only">Your events</caption>
        <thead>
          <tr>
            {columnsFor(admin).map((column) => (
              <th key={column.label} scope="col" className={column.width}>
                {column.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {events.map((event) => (
            <EventRow
              key={event.id}
              admin={admin}
              event={event}
              onEdit={() => onEdit(event)}
              onAddSeats={() => onAddSeats(event)}
              onDelete={() => onDelete(event)}
            />
          ))}
        </tbody>
      </table>
    </div>
  );
}

/**
 * Frame 04's row. The date is two lines rather than one `·` stamp so the day
 * column stays scannable, and the seat cell pairs the bar with the count and
 * the event's on-sale state — the three readings of the same inventory.
 */
function EventRow({
  admin,
  event,
  onEdit,
  onAddSeats,
  onDelete,
}: {
  admin: boolean;
  event: EventDto;
  onEdit: () => void;
  onAddSeats: () => void;
  onDelete: () => void;
}) {
  const soldOut = event.seatsAvailable === 0;
  const fill =
    event.seatsTotal === 0 ? 0 : Math.round((event.seatsAvailable / event.seatsTotal) * 100);
  // `formatIST` is the one formatter that owns the zone (D15); the two lines are
  // its two halves, not a second formatter that could drift.
  const [day, clock] = formatIST(event.startsAt).split(" · ");

  return (
    <tr>
      <td className="whitespace-nowrap">
        <span className="inline-block rounded bg-surface-2 px-1.5 py-0.5 text-[0.6875rem] font-semibold tracking-[0.04em] text-ink-2 tabular">
          {event.code}
        </span>
      </td>

      <td>
        <div className="ev-cell">
          <span className="ev-thumb" data-cat={event.category} aria-hidden="true" />
          <span>
            <strong>{event.name}</strong>
            <small>{event.venue}</small>
          </span>
        </div>
      </td>

      {admin && (
        <td>
          <OrganizerEmail email={event.organizerEmail} />
        </td>
      )}

      <td className="whitespace-nowrap">
        <span className="block text-ink-2 tabular">{day ?? ""}</span>
        <span className="block text-[0.6875rem] text-muted tabular">{clock ?? ""}</span>
      </td>

      <td className="whitespace-nowrap">
        <span
          aria-hidden="true"
          className={soldOut ? "seat-bar seat-bar-empty" : "seat-bar"}
        >
          <i style={{ "--fill": `${fill}%` } as CSSProperties} />
        </span>
        <span className="flex items-center gap-1.5">
          <span className={soldOut ? "font-semibold text-danger tabular" : "text-muted tabular"}>
            {`seats ${event.seatsAvailable}/${event.seatsTotal}`}
          </span>
          <span className={soldOut ? "pill pill-danger" : "pill pill-success"}>
            {soldOut ? "Sold out" : "On sale"}
          </span>
        </span>
      </td>

      <td className="whitespace-nowrap text-muted tabular">{formatINR(event.pricePaise)}</td>

      <td className="whitespace-nowrap">
        <div className="row-actions flex-wrap">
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

/**
 * Who owns the row, for the one list that spans owners. A long address must
 * not widen the table, so it truncates and keeps the full value in `title`;
 * an admin row that somehow lacks the field still gets a visible cell.
 */
function OrganizerEmail({ email }: { email: string | null | undefined }) {
  if (email === null || email === undefined || email === "") {
    return <span className="text-[0.75rem] text-muted">—</span>;
  }

  return (
    <span className="block max-w-[9rem] truncate text-[0.75rem] text-muted" title={email}>
      {email}
    </span>
  );
}

function NoEventsYet({ admin }: { admin: boolean }) {
  return (
    <div className="card mt-3 flex flex-col items-center gap-2 px-6 py-12 text-center">
      <p className="card-title text-ink">
        {admin ? "No events on the platform yet." : "No events yet."}
      </p>
      <p className="max-w-sm text-[0.8125rem] text-muted">
        Publish your first event below — it appears here the moment it is created.
      </p>
    </div>
  );
}

function NoMatches({ onClear }: { onClear: () => void }) {
  return (
    <div className="card mt-3 flex flex-col items-center gap-3 px-6 py-12 text-center">
      <p className="card-title text-ink">No events match those filters.</p>
      <button type="button" className="btn btn-ghost btn-sm" onClick={onClear}>
        Clear filters
      </button>
    </div>
  );
}

function ErrorCard({ onRetry }: { onRetry: () => void }) {
  return (
    <div className="card mt-3 flex flex-col items-center gap-3 px-6 py-10 text-center">
      <p role="alert" className="card-title text-ink">
        Something went wrong.
      </p>
      <p className="max-w-sm text-[0.8125rem] text-muted">
        Your events didn&apos;t come back. Retrying is safe — nothing was changed.
      </p>
      <button type="button" className="btn btn-primary btn-sm" onClick={onRetry}>
        Retry
      </button>
    </div>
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
