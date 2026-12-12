import type { BookingStatus } from "../../api/types";

const STYLES: Record<BookingStatus, string> = {
  confirmed: "rounded-full border border-line bg-accent-soft px-2 py-0.5 text-xs text-success",
  cancelled: "rounded-full border border-line px-2 py-0.5 text-xs text-muted",
};

/** §7.3: the one place a booking status becomes words and a colour. */
export function StatusPill({ status }: { status: BookingStatus }) {
  return (
    <span className={STYLES[status]}>{status === "cancelled" ? "Cancelled" : "Confirmed"}</span>
  );
}
