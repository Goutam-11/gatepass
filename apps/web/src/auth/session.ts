import type { PublicUser } from "../api/types";

/**
 * D7: one JWT access token in localStorage, sent as `Authorization: Bearer`.
 * The user object rides along so a reload can paint the header before the first
 * authenticated request; the token remains the only thing the API trusts.
 */
const STORAGE_KEY = "gatepass.session.v1";

export type Session = { token: string; user: PublicUser };

export function readSession(): Session | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw === null) {
      return null;
    }

    const parsed: unknown = JSON.parse(raw);
    if (!isSession(parsed)) {
      return null;
    }

    return parsed;
  } catch {
    return null;
  }
}

export function writeSession(session: Session): void {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(session));
}

export function clearSession(): void {
  localStorage.removeItem(STORAGE_KEY);
}

/** The API client reads the token per request, so a promotion needs no rewiring. */
export function storedToken(): string | null {
  return readSession()?.token ?? null;
}

function isSession(value: unknown): value is Session {
  if (typeof value !== "object" || value === null) {
    return false;
  }

  const { token, user } = value as { token?: unknown; user?: unknown };
  if (typeof token !== "string" || token.length === 0) {
    return false;
  }

  if (typeof user !== "object" || user === null) {
    return false;
  }

  const { id, email, role } = user as { id?: unknown; email?: unknown; role?: unknown };

  return (
    typeof id === "string" &&
    typeof email === "string" &&
    (role === "USER" || role === "ORGANIZER" || role === "ADMIN")
  );
}
