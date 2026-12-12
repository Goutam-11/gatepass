import { useQueryClient } from "@tanstack/react-query";
import { useId, useRef, useState } from "react";
import { eventsApi } from "../../api/gateway";
import type { BookingDto, EventDto } from "../../api/types";
import { CloseIcon, LockIcon } from "../../components/icons";
import { formatIST } from "../../lib/format";
import { useDismissOnEscape } from "../../lib/useDialogDismiss";
import { useFocusTrap } from "../../lib/useFocusTrap";
import { describeBookingFailure } from "./bookingErrors";
import { bookingGate } from "./bookingRules";
import { BookingSummary } from "./BookingSummary";
import { BookingSuccess } from "./BookingSuccess";
import { TicketStepper } from "./TicketStepper";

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
 *
 * The dialog is a keyboard island: `useFocusTrap` moves focus in on open, wraps
 * Tab and hands focus back to the opener on close. It is released while the
 * write is in flight (`!pending`), the same as the organizer dialogs.
 */
export function BookingModal({ event, onClose, book }: BookingModalProps) {
  const headingId = useId();
  const dialogRef = useRef<HTMLDivElement>(null);
  const queryClient = useQueryClient();
  const [tickets, setTickets] = useState(1);
  const [booking, setBooking] = useState<BookingDto | null>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Both ceilings and the closed reason are server rules, derived in one place.
  const { maxTickets, closedLabel } = bookingGate(event);
  const blocked = closedLabel !== null;

  useDismissOnEscape(onClose);
  useFocusTrap(dialogRef, !pending);

  async function handleConfirm(): Promise<void> {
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
      // the dialog knows about and leaves the choice of tickets with the user.
      setError(describeBookingFailure(failure, event.seatsAvailable));
    } finally {
      setPending(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-ink/55 p-4 backdrop-blur-[2px]"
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
        className="card dialog-in max-h-[calc(100dvh-2rem)] w-full max-w-lg overflow-y-auto p-6 outline-none"
      >
        <header className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h2
              id={headingId}
              className="font-display text-[1.4375rem] leading-[1.08] font-semibold tracking-[-0.028em] text-ink"
            >
              {event.name}
            </h2>
            <p className="mt-1.5 text-[0.8125rem] leading-snug text-muted">
              <time dateTime={event.startsAt}>{formatIST(event.startsAt)}</time>
              <span aria-hidden="true"> · </span>
              <span>{event.venue}</span>
            </p>
          </div>

          <button
            type="button"
            aria-label="Close"
            onClick={onClose}
            className="btn btn-quiet -mt-1.5 -mr-1.5 shrink-0 px-2"
          >
            <CloseIcon className="size-[18px]" />
          </button>
        </header>

        {booking === null ? (
          <>
            <div className="mt-6 flex items-center justify-between gap-4">
              <span className="text-[0.8125rem] font-medium text-ink-2">Tickets</span>

              <TicketStepper value={tickets} max={maxTickets} onChange={setTickets} />
            </div>

            <BookingSummary
              pricePaise={event.pricePaise}
              tickets={tickets}
              seatsAvailable={event.seatsAvailable}
            />

            {error === null ? null : (
              <p
                role="alert"
                className="mt-4 rounded-[var(--radius-panel)] border border-danger/25 bg-danger-soft px-3 py-2 text-[0.8125rem] leading-snug text-danger"
              >
                {error}
              </p>
            )}

            <button
              type="button"
              onClick={() => {
                void handleConfirm();
              }}
              disabled={pending || blocked}
              className={`mt-6 w-full ${blocked ? "btn btn-blocked" : "btn btn-primary"}`}
            >
              {blocked ? <LockIcon className="size-4" /> : null}
              {closedLabel ?? "Confirm booking"}
            </button>
          </>
        ) : (
          <BookingSuccess tickets={booking.tickets} eventName={event.name} />
        )}
      </div>
    </div>
  );
}
