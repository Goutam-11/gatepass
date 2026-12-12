import { Link } from "react-router";
import { CheckIcon } from "../../components/icons";

type BookingSuccessProps = {
  tickets: number;
  eventName: string;
};

/**
 * The post-booking body: the stub peels off the counter (`ticket-peel`), states
 * the confirmation and the ticket count, and points at /bookings.
 */
export function BookingSuccess({ tickets, eventName }: BookingSuccessProps) {
  return (
    <div className="ticket-peel mt-6 flex flex-col items-center gap-4 border-t border-dashed border-line pt-8 pb-1 text-center">
      <span className="grid size-12 place-items-center rounded-full bg-success-soft text-success">
        <CheckIcon className="size-6" />
      </span>

      <p className="card-title max-w-[22rem] text-ink">
        Booked. {tickets} tickets for {eventName}.
      </p>

      <Link to="/bookings" className="btn btn-primary w-full">
        View bookings
      </Link>
    </div>
  );
}
