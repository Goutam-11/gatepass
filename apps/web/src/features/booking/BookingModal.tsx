import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useId, useRef, useState } from "react";
import { Link } from "react-router";
import { eventsApi } from "../../api/gateway";
import type { BookingDto, EventDto } from "../../api/types";
import { formatIST } from "../../lib/format";
import { BookingSummary } from "./BookingSummary";
import { TicketStepper } from "./TicketStepper";
import { useDismissOnEscape } from "./useDialogDismiss";

export type BookingModalProps = {
  event: EventDto;
  onClose: () => void;
  /** Test seam; production defaults to POST /api/events/:id/book. */
  book?: (tickets: number) => Promise<BookingDto>;
};

/**
 * The booking dialog (D21): a ticket stepper with a live paise total, a 409
 * that re-renders inline, and a success state that links to /bookings. Seat
 * arithmetic stays on the server; this component only asks.
 */
export function BookingModal({ event, onClose, book }: BookingModalProps) {
  const headingId = useId();
  const dialogRef = useRef<HTMLDivElement>(null);
  const queryClient = useQueryClient();
  const [tickets, setTickets] = useState(1);
  const [booking, setBooking] = useState<BookingDto | null>(null);
  const [pending, setPending] = useState(false);

  // The server's per-request cap is 10; the seats left may be tighter. Both
  // ceilings are surfaced on the plus button rather than in a later 409.
  const maxTickets = Math.min(10, event.seatsAvailable);

  useEffect(() => {
    dialogRef.current?.focus();
  }, []);

  useDismissOnEscape(onClose);

  async function handleConfirm(): Promise<void> {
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
      ]);
      setBooking(created);
    } finally {
      setPending(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4"
      onMouseDown={(mouseEvent) => {
        if (mouseEvent.target === mouseEvent.currentTarget) {
          onClose();
        }
      }}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={headingId}
        tabIndex={-1}
        className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl outline-none"
      >
        <header className="flex items-start justify-between gap-4">
          <div>
            <h2
              id={headingId}
              className="text-lg font-semibold tracking-tight text-slate-900"
            >
              {event.name}
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              {formatIST(event.startsAt)} · {event.venue}
            </p>
          </div>

          <button
            type="button"
            aria-label="Close"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900"
          >
            <span aria-hidden="true">✕</span>
          </button>
        </header>

        {booking === null ? (
          <>
            <div className="mt-6 flex items-center justify-between">
              <span className="text-sm font-medium text-slate-900">Tickets</span>

              <TicketStepper value={tickets} max={maxTickets} onChange={setTickets} />
            </div>

            <BookingSummary
              pricePaise={event.pricePaise}
              tickets={tickets}
              seatsAvailable={event.seatsAvailable}
            />

            <button
              type="button"
              onClick={() => {
                void handleConfirm();
              }}
              disabled={pending}
              className="mt-6 w-full rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-50"
            >
              Confirm booking
            </button>
          </>
        ) : (
          <div className="mt-6 text-center">
            <span aria-hidden="true" className="text-3xl text-emerald-600">
              ✓
            </span>
            <p className="mt-3 text-base font-medium text-slate-900">
              Booked. {booking.tickets} tickets for {event.name}.
            </p>
            <Link
              to="/bookings"
              className="mt-4 inline-block rounded-xl border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-900 hover:bg-slate-50"
            >
              View bookings
            </Link>
          </div>
        )}
      </div>
    </div>
  );
}
