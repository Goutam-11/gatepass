import { apiRequest } from "./client";
import type { BookingWithEvent, Page } from "./types";

export const bookingsApi = {
  mine(page: number, pageSize: number): Promise<Page<BookingWithEvent>> {
    const params = new URLSearchParams({ page: String(page), pageSize: String(pageSize) });
    return apiRequest<Page<BookingWithEvent>>(`/api/bookings/me?${params.toString()}`);
  },

  cancel(bookingId: string): Promise<BookingWithEvent> {
    return apiRequest<BookingWithEvent>(
      `/api/bookings/${encodeURIComponent(bookingId)}/cancel`,
      { method: "POST" },
    );
  },
};
