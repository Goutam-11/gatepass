import { Link } from "react-router";
import { AlertIcon, TicketIcon } from "../../components/icons";

/** Four stub-shaped skeleton rows — §7.5 asks for skeletons, never a spinner. */
const SKELETON_ROWS = [0, 1, 2, 3];

export function BookingSkeletons() {
  return (
    <ul aria-hidden="true" className="mt-6 grid gap-3">
      {SKELETON_ROWS.map((row) => (
        <li
          key={row}
          data-testid="booking-skeleton"
          className="card flex items-center gap-3.5 p-4"
        >
          <div className="skeleton size-14 shrink-0 rounded-[var(--radius-control)]" />
          <div className="min-w-0 flex-1">
            <div className="skeleton h-4 w-2/5" />
            <div className="mt-2.5 h-3 w-3/5" />
            <div className="mt-2 h-3 w-1/4" />
          </div>
          <div className="skeleton h-8 w-20 rounded-[var(--radius-control)]" />
        </li>
      ))}
    </ul>
  );
}

/** §7.5: `No bookings yet.` + `Browse events` — one card, one action. */
export function NoBookings() {
  return (
    <div className="card mt-6 overflow-hidden">
      <div aria-hidden="true" className="quilt-strip opacity-60" />
      <div className="flex flex-col items-center gap-3 px-6 py-14 text-center">
        <span className="grid size-11 place-items-center rounded-full bg-accent-soft text-accent-strong">
          <TicketIcon className="size-5" />
        </span>
        <p className="card-title text-ink">No bookings yet.</p>
        <Link to="/" className="btn btn-primary btn-sm mt-1">
          Browse events
        </Link>
      </div>
    </div>
  );
}

/** §7.5: one failure state for the list, with a retry that actually refetches. */
export function BookingsError({ onRetry }: { onRetry: () => void }) {
  return (
    <div className="card mt-6 overflow-hidden border-danger/25">
      <div className="flex flex-col items-center gap-3 px-6 py-14 text-center">
        <span className="grid size-11 place-items-center rounded-full bg-danger-soft text-danger">
          <AlertIcon className="size-5" />
        </span>
        <p className="card-title text-ink">Something went wrong.</p>
        <button type="button" onClick={onRetry} className="btn btn-primary btn-sm mt-1">
          Retry
        </button>
      </div>
    </div>
  );
}
