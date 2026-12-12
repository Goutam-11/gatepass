import type { BookingStatus } from "../../api/types";

const STYLES: Record<BookingStatus, string> = {
  confirmed: "pill pill-success",
  cancelled: "pill pill-muted",
};

/** §7.3: the one place a booking status becomes words and a colour. */
export function StatusPill({ status }: { status: BookingStatus }) {
  return (
    <span className={STYLES[status]}>{status === "cancelled" ? "Cancelled" : "Confirmed"}</span>
  );
}
