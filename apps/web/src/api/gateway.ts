import { apiRequest } from "./client";
import type {
  AuthResponse,
  BookingDto,
  EventCreateInput,
  EventDto,
  EventFilters,
  EventUpdateInput,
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
    return apiRequest<BookingDto>(`${eventUrl(eventId)}/book`, {
      method: "POST",
      body: JSON.stringify({ tickets }),
    });
  },

  /** PUT is PATCH-shaped: only the keys present are sent and written. */
  update(eventId: string, patch: EventUpdateInput): Promise<EventDto> {
    return apiRequest<EventDto>(eventUrl(eventId), {
      method: "PUT",
      body: JSON.stringify(patch),
    });
  },

  /** The one door for inventory growth; `seatsTotal` cannot ride on PUT. */
  addSeats(eventId: string, seats: number): Promise<EventDto> {
    return apiRequest<EventDto>(`${eventUrl(eventId)}/add-seats`, {
      method: "POST",
      body: JSON.stringify({ seats }),
    });
  },

  remove(eventId: string): Promise<void> {
    return apiRequest<void>(eventUrl(eventId), { method: "DELETE" });
  },
};

/** One encoder for every event-scoped URL, so an id can never be half-escaped. */
function eventUrl(eventId: string): string {
  return `/api/events/${encodeURIComponent(eventId)}`;
}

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
