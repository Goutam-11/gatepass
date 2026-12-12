import { Link } from "react-router";

type BookingSuccessProps = {
  tickets: number;
  eventName: string;
};

/**
 * The post-booking body: the confirmation, the ticket count, and the one place
 * the modal points at /bookings.
 */
export function BookingSuccess({ tickets, eventName }: BookingSuccessProps) {
  return (
    <div className="mt-6 text-center">
      <span aria-hidden="true" className="text-3xl text-emerald-600">
        ✓
      </span>
      <p className="mt-3 text-base font-medium text-slate-900">
        Booked. {tickets} tickets for {eventName}.
      </p>
      <Link
        to="/bookings"
        className="mt-4 inline-block rounded-xl border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-900 hover:bg-slate-50"
      >
        View bookings
      </Link>
    </div>
  );
}
