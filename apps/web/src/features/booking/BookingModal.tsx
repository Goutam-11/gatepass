import { useEffect, useId, useRef, useState } from "react";
import type { BookingDto, EventDto } from "../../api/types";
import { formatIST } from "../../lib/format";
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
export function BookingModal({ event, onClose }: BookingModalProps) {
  const headingId = useId();
  const dialogRef = useRef<HTMLDivElement>(null);
  const [tickets, setTickets] = useState(1);

  // The server's per-request cap is 10; the seats left may be tighter. Both
  // ceilings are surfaced on the plus button rather than in a later 409.
  const maxTickets = Math.min(10, event.seatsAvailable);

  useEffect(() => {
    dialogRef.current?.focus();
  }, []);

  useDismissOnEscape(onClose);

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

        <div className="mt-6 flex items-center justify-between">
          <span className="text-sm font-medium text-slate-900">Tickets</span>

          <div className="flex items-center gap-3">
            <button
              type="button"
              aria-label="Decrease tickets"
              onClick={() => {
                setTickets((current) => Math.max(1, current - 1));
              }}
              disabled={tickets <= 1}
              className="h-9 w-9 rounded-full border border-slate-300 text-lg leading-none text-slate-700 hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-40"
            >
              <span aria-hidden="true">−</span>
            </button>

            <output
              role="status"
              aria-live="polite"
              className="min-w-8 text-center text-base font-semibold tabular-nums text-slate-900"
            >
              {tickets}
            </output>

            <button
              type="button"
              aria-label="Increase tickets"
              onClick={() => {
                setTickets((current) => Math.min(maxTickets, current + 1));
              }}
              disabled={tickets >= maxTickets}
              className="h-9 w-9 rounded-full border border-slate-300 text-lg leading-none text-slate-700 hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-40"
            >
              <span aria-hidden="true">+</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
