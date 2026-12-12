import type { ApiErrorBody } from "./types";
import { storedToken } from "../auth/session";

/**
 * Every failure arrives as `{ error: { code, message, fields? } }`; this class
 * keeps all three so a screen can branch on the code instead of matching prose.
 */
export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly fields: Record<string, string> | undefined;

  constructor(
    status: number,
    code: string,
    message: string,
    fields?: Record<string, string>,
  ) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
    this.fields = fields;
  }
}

/**
 * One hook for "the session is no longer valid": the shell registers a
 * redirect to /login?returnTo=..., and the client calls it only for the
 * guard's NOT_AUTHENTICATED answer — a failed login is INVALID_CREDENTIALS and
 * must stay on the form.
 */
type UnauthorizedHandler = () => void;

let unauthorizedHandler: UnauthorizedHandler | null = null;
let redirecting = false;

export function setUnauthorizedHandler(handler: UnauthorizedHandler | null): void {
  unauthorizedHandler = handler;
}

function notifyUnauthenticated(): void {
  if (redirecting) {
    return;
  }

  redirecting = true;
  try {
    unauthorizedHandler?.();
  } finally {
    // A burst of parallel 401s (a list plus a profile fetch) must produce one
    // redirect; the flag clears on the next task so a later expiry still works.
    setTimeout(() => {
      redirecting = false;
    }, 0);
  }
}

export async function apiRequest<T>(path: string, init: RequestInit = {}): Promise<T> {
  const token = storedToken();
  const headers = new Headers(init.headers);
  headers.set("Accept", "application/json");

  if (init.body !== undefined) {
    headers.set("Content-Type", "application/json");
  }

  if (token !== null) {
    headers.set("Authorization", `Bearer ${token}`);
  }

  const response = await fetch(path, { ...init, headers });

  if (response.status === 204) {
    return undefined as T;
  }

  const body: unknown = await response.json().catch(() => null);

  if (!response.ok) {
    const error = readError(body);
    if (response.status === 401 && error.code === "NOT_AUTHENTICATED") {
      notifyUnauthenticated();
    }

    throw new ApiError(response.status, error.code, error.message, error.fields);
  }

  return body as T;
}

function readError(body: unknown): {
  code: string;
  message: string;
  fields: Record<string, string> | undefined;
} {
  const parsed = body as ApiErrorBody | null;
  const error = parsed?.error;

  return {
    code: typeof error?.code === "string" ? error.code : "UNKNOWN",
    message:
      typeof error?.message === "string" && error.message.length > 0
        ? error.message
        : "Something went wrong. Try again.",
    fields: error?.fields,
  };
}
