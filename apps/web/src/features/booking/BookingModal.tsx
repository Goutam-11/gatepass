import type { BookingDto, EventDto } from "../../api/types";

export type BookingModalProps = {
  event: EventDto;
  onClose: () => void;
  /** Test seam; production defaults to POST /api/events/:id/book. */
  book?: (tickets: number) => Promise<BookingDto>;
};

/**
 * Phase 7 stub — the dashboard teammate renders this and the booking teammate
 * replaces the body. Keeping the prop contract here means the dashboard can be
 * built and tested before the modal exists.
 */
export function BookingModal(_props: BookingModalProps) {
  return null;
}
