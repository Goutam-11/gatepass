import { Link } from "react-router";

/** Four rows of grey bars — §7.5 asks for skeletons, never a spinner. */
const SKELETON_ROWS = [0, 1, 2, 3];

export function BookingSkeletons() {
  return (
    <ul
      aria-hidden="true"
      className="mt-6 divide-y divide-line rounded-card border border-line bg-surface"
    >
      {SKELETON_ROWS.map((row) => (
        <li key={row} data-testid="booking-skeleton" className="px-4 py-5">
          <div className="h-4 w-1/3 animate-pulse rounded bg-line" />
          <div className="mt-3 h-3 w-1/2 animate-pulse rounded bg-line/70" />
          <div className="mt-2 h-3 w-1/4 animate-pulse rounded bg-line/70" />
        </li>
      ))}
    </ul>
  );
}

/** §7.5: `No bookings yet.` + `Browse events`. */
export function NoBookings() {
  return (
    <div className="mt-6 rounded-card border border-line bg-surface px-6 py-12 text-center">
      <p className="text-ink">No bookings yet.</p>
      <Link to="/" className="btn mt-4 bg-ink px-3 py-1.5 text-white hover:bg-ink/85">
        Browse events
      </Link>
    </div>
  );
}

/** §7.5: one failure state for the list, with a retry that actually refetches. */
export function BookingsError({ onRetry }: { onRetry: () => void }) {
  return (
    <div className="mt-6 rounded-card border border-line bg-surface px-6 py-12 text-center">
      <p className="text-ink">Something went wrong.</p>
      <button
        type="button"
        onClick={onRetry}
        className="btn mt-4 bg-ink px-3 py-1.5 text-white hover:bg-ink/85"
      >
        Retry
      </button>
    </div>
  );
}
