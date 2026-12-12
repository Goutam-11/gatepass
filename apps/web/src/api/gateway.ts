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
    return sendJson<AuthResponse>("/api/auth/register", "POST", { email, password });
  },

  login(email: string, password: string): Promise<AuthResponse> {
    return sendJson<AuthResponse>("/api/auth/login", "POST", { email, password });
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

  /** D32: one event by id, so the event page does not page the catalogue. */
  get(eventId: string): Promise<EventDto> {
    return apiRequest<EventDto>(eventUrl(eventId));
  },

  create(input: EventCreateInput): Promise<EventDto> {
    return sendJson<EventDto>("/api/events", "POST", input);
  },

  book(eventId: string, tickets: number): Promise<BookingDto> {
    return sendJson<BookingDto>(`${eventUrl(eventId)}/book`, "POST", { tickets });
  },

  /** PUT is PATCH-shaped: only the keys present are sent and written. */
  update(eventId: string, patch: EventUpdateInput): Promise<EventDto> {
    return sendJson<EventDto>(eventUrl(eventId), "PUT", patch);
  },

  /** The one door for inventory growth; `seatsTotal` cannot ride on PUT. */
  addSeats(eventId: string, seats: number): Promise<EventDto> {
    return sendJson<EventDto>(`${eventUrl(eventId)}/add-seats`, "POST", { seats });
  },

  remove(eventId: string): Promise<void> {
    return apiRequest<void>(eventUrl(eventId), { method: "DELETE" });
  },
};

/** One JSON write path: the Content-Type and the body encoding cannot drift. */
function sendJson<T>(path: string, method: "POST" | "PUT", body: unknown): Promise<T> {
  return apiRequest<T>(path, { method, body: JSON.stringify(body) });
}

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
