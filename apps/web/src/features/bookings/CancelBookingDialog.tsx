import { useRef } from "react";
import type { BookingWithEvent } from "../../api/types";
import { DialogShell } from "../../components/DialogShell";
import { formatINR } from "../../lib/format";
import { ticketCopy } from "./bookingState";

export type CancelBookingDialogProps = {
  booking: BookingWithEvent;
  /** A request is in flight; the dialog stays, inert, until it settles. */
  busy: boolean;
  /** The hook's copy for a failed attempt; rendered inside the dialog. */
  error: string | null;
  onClose(): void;
  /** Rejects when the API refused; `error` already carries the words. */
  onConfirm(): Promise<void>;
};

/**
 * §5.8's destructive step, asked before it is taken: the event, the seats and
 * the money on one side, `Keep booking` focused first and `Cancel booking` in
 * the danger style on the other. Escape, the backdrop and Close are the safe
 * way out; while a request is in flight the shell locks all three and both
 * buttons, and a failure is reported in place instead of closing.
 */
export function CancelBookingDialog({
  booking,
  busy,
  error,
  onClose,
  onConfirm,
}: CancelBookingDialogProps) {
  const keepRef = useRef<HTMLButtonElement>(null);
  const eventName = booking.event?.name ?? "This event was removed.";

  async function confirm(): Promise<void> {
    try {
      await onConfirm();
      onClose();
    } catch {
      // `useCancelBooking` owns the copy; the dialog stays open to show it.
    }
  }

  return (
    <DialogShell
      title="Cancel this booking?"
      initialFocusRef={keepRef}
      onClose={onClose}
      busy={busy}
    >
      <p className="mt-3 font-display text-[1.0625rem] leading-tight font-semibold tracking-[-0.02em] text-ink">
        {eventName}
      </p>
      <p className="mt-1 text-[0.8125rem] text-muted tabular">
        {`${ticketCopy(booking.tickets)} · ${formatINR(booking.totalPaise)}`}
      </p>

      {error === null ? null : (
        <p role="alert" className="mt-3 text-[0.8125rem] font-semibold text-danger">
          {error}
        </p>
      )}

      <div className="mt-5 flex flex-wrap justify-end gap-2">
        <button
          ref={keepRef}
          type="button"
          onClick={onClose}
          disabled={busy}
          className="btn btn-ghost btn-sm"
        >
          Keep booking
        </button>
        <button
          type="button"
          onClick={() => void confirm()}
          disabled={busy}
          className="btn btn-danger btn-sm"
        >
          Cancel booking
        </button>
      </div>
    </DialogShell>
  );
}
