import { apiRequest } from "./client";
import type {
  AuthResponse,
  BookingDto,
  EventCreateInput,
  EventDto,
  EventFilters,
  Page,
} from "./types";

export const authApi = {
  register(email: string, password: string): Promise<AuthResponse> {
    return apiRequest<AuthResponse>("/api/auth/register", {
      method: "POST",
      body: JSON.stringify({ email, password }),
    });
  },

  login(email: string, password: string): Promise<AuthResponse> {
    return apiRequest<AuthResponse>("/api/auth/login", {
      method: "POST",
      body: JSON.stringify({ email, password }),
    });
  },

  /** D10: idempotent promotion; the response carries a fresh token because the role claim changed. */
  becomeOrganizer(): Promise<AuthResponse> {
    return apiRequest<AuthResponse>("/api/auth/become-organizer", { method: "POST" });
  },
};

export const eventsApi = {
  list(filters: EventFilters = {}): Promise<Page<EventDto>> {
    return apiRequest<Page<EventDto>>(`/api/events${queryString(filters)}`);
  },

  mine(filters: EventFilters = {}): Promise<Page<EventDto>> {
    return apiRequest<Page<EventDto>>(`/api/events/mine${queryString(filters)}`);
  },

  create(input: EventCreateInput): Promise<EventDto> {
    return apiRequest<EventDto>("/api/events", {
      method: "POST",
      body: JSON.stringify(input),
    });
  },

  book(eventId: string, tickets: number): Promise<BookingDto> {
    return apiRequest<BookingDto>(`/api/events/${encodeURIComponent(eventId)}/book`, {
      method: "POST",
      body: JSON.stringify({ tickets }),
    });
  },
};

/** Only defined, non-empty values reach the wire; an absent key means "not filtering". */
export function queryString(filters: EventFilters): string {
  const params = new URLSearchParams();

  for (const [key, value] of Object.entries(filters)) {
    if (value === undefined || value === null || value === "") {
      continue;
    }

    params.set(key, String(value));
  }

  const encoded = params.toString();
  return encoded.length === 0 ? "" : `?${encoded}`;
}
