import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Link, useNavigate } from "react-router";
import { ApiError } from "../../api/client";
import { eventsApi } from "../../api/gateway";
import type { BookingDto, EventDto } from "../../api/types";
import { useAuth } from "../../auth/AuthContext";
import { CheckIcon, LockIcon, MinusIcon, PlusIcon } from "../../components/icons";
import { ExistingBookings } from "./ExistingBookings";
import { formatINR, isStarted } from "../../lib/format";

/** The API's per-request cap (PLAN §3.4): one booking is never more than ten seats. */
const MAX_TICKETS_PER_BOOKING = 10;

export type BookingPanelProps = {
  event: EventDto;
  /** Test seam; production defaults to POST /api/events/:id/book. */
  book?: (tickets: number) => Promise<BookingDto>;
};

/**
 * The booking form, now a sticky rail on the event page instead of a dialog.
 * It keeps every rule the modal owned: `1 ≤ tickets ≤ min(10, seatsAvailable)`,
 * the live paise total, the 409 re-rendered inline, the success state that
 * links to /bookings, and the three list invalidations. Seat arithmetic stays
 * on the server; this panel only asks.
 *
 * The page is public but booking is not: a signed-out Confirm leaves for
 * /login?returnTo=/events/<id>, exactly as the dashboard gate did.
 */
export function BookingPanel({ event, book }: BookingPanelProps) {
  const { session } = useAuth();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [tickets, setTickets] = useState(1);
  const [booking, setBooking] = useState<BookingDto | null>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Both ceilings and the closed reason are server rules, derived in one place.
  const maxTickets = Math.min(MAX_TICKETS_PER_BOOKING, event.seatsAvailable);
  const soldOut = event.seatsAvailable === 0;
  const started = !soldOut && isStarted(event.startsAt);
  const closedLabel = soldOut ? "Sold out" : started ? "Booking closed" : null;
  const totalPaise = event.pricePaise * tickets;

  async function handleConfirm(): Promise<void> {
    if (session === null) {
      navigate(`/login?returnTo=${encodeURIComponent(`/events/${event.id}`)}`);
      return;
    }

    setError(null);
    setPending(true);
    try {
      const created = await (book ?? ((count: number) => eventsApi.book(event.id, count)))(
        tickets,
      );

      // The seat counter lives in both lists; refetch so the dashboard's
      // scarcity line and My bookings agree with the server that just wrote.
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["events"] }),
        queryClient.invalidateQueries({ queryKey: ["bookings"] }),
        // The organizer console shows the same seat counters; a booking moves them.
        queryClient.invalidateQueries({ queryKey: ["my-events"] }),
      ]);
      setBooking(created);
    } catch (failure) {
      // The event prop can be a few seconds stale, so the 409 names the seats
      // the panel knows about and leaves the choice of tickets with the user.
      setError(describeBookingFailure(failure, event.seatsAvailable));
    } finally {
      setPending(false);
    }
  }

  return (
    <aside className="book-panel" aria-label="Book tickets">
      {booking === null ? (
        <>
          <div className="book-panel-head">
            <p className="eyebrow">From</p>
            <p className="book-price">
              {formatINR(event.pricePaise)} <span>per ticket</span>
            </p>
            <p className="meta">
              {`${event.seatsAvailable} of ${event.seatsTotal} seats left · all fees in`}
            </p>
          </div>

          <ExistingBookings eventId={event.id} />

          <div className="book-row">
            <span className="stepper-label">Tickets</span>
            <div className="stepper-ctrl">
              <button
                type="button"
                aria-label="Decrease tickets"
                onClick={() => {
                  setTickets(Math.max(1, tickets - 1));
                }}
                disabled={tickets <= 1}
                className="step-btn"
              >
                <MinusIcon className="size-4" />
              </button>

              <output role="status" aria-live="polite" className="step-value">
                {tickets}
              </output>

              <button
                type="button"
                aria-label="Increase tickets"
                onClick={() => {
                  setTickets(Math.min(maxTickets, tickets + 1));
                }}
                disabled={tickets >= maxTickets}
                className="step-btn"
              >
                <PlusIcon className="size-4" />
              </button>
            </div>
          </div>

          <p className="meta">{`${formatINR(event.pricePaise)} each · up to 10 per booking`}</p>

          <div className="dialog-rule" aria-hidden="true" />

          <dl className="summary">
            <div>
              <dt>{`${tickets} × ${formatINR(event.pricePaise)}`}</dt>
              <dd>{formatINR(totalPaise)}</dd>
            </div>
            <div>
              <dt>Booking fee</dt>
              <dd>{formatINR(0)}</dd>
            </div>
            <div>
              <dt>Total</dt>
              <dd data-testid="booking-total" className="summary-total">
                {formatINR(totalPaise)}
              </dd>
            </div>
          </dl>

          {error === null ? null : (
            <p
              role="alert"
              className="rounded-[var(--radius-panel)] border border-danger/25 bg-danger-soft px-3 py-2 text-[0.8125rem] leading-snug text-danger"
            >
              {error}
            </p>
          )}

          <button
            type="button"
            onClick={() => {
              void handleConfirm();
            }}
            disabled={pending || closedLabel !== null}
            className={`btn w-full ${closedLabel === null ? "btn-primary" : "btn-blocked"}`}
          >
            {closedLabel === null ? null : <LockIcon className="size-4" />}
            {closedLabel ?? "Confirm booking"}
          </button>

          <p className="fine-print">
            You&apos;ll get a pass in My bookings. Cancel any time before the event starts.
          </p>

          <div className="panel-trust">
            <span>
              <LockIcon />Secure checkout
            </span>
            <span>
              <CheckIcon />
              Instant confirmation
            </span>
          </div>
        </>
      ) : (
        <div className="ticket-peel flex flex-col items-center gap-4 border-t border-dashed border-line pt-8 pb-1 text-center">
          <span className="grid size-12 place-items-center rounded-full bg-success-soft text-success">
            <CheckIcon className="size-6" />
          </span>

          <p className="card-title max-w-[22rem] text-ink">
            Booked. {booking.tickets} tickets for {event.name}.
          </p>

          <Link to="/bookings" className="btn btn-primary w-full">
            View bookings
          </Link>
        </div>
      )}
    </aside>
  );
}

/**
 * Every failure the booking call can produce, as copy, in one place. The
 * server's message never reaches the DOM: a 500 can name internals.
 *
 * The 409 branch speaks from the seats the panel was painted with — the event
 * may be a few seconds stale, and the user still decides the new count.
 */
function describeBookingFailure(failure: unknown, seatsAvailable: number): string {
  if (failure instanceof ApiError) {
    if (failure.code === "EVENT_NOT_BOOKABLE") {
      return `Only ${seatsAvailable} seats left — adjust your tickets.`;
    }

    if (failure.code === "RATE_LIMITED") {
      return "Too many booking attempts. Try again in a minute.";
    }
  }

  return "Something went wrong. Try again.";
}
