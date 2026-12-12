import { afterEach, describe, expect, it, vi } from "vitest";
import { writeSession } from "../auth/session";
import { ApiError, apiRequest, setUnauthorizedHandler } from "./client";

function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

function stubFetch(handler: (path: string, init: RequestInit | undefined) => Response): {
  calls: (readonly [string, RequestInit | undefined])[];
} {
  const calls: (readonly [string, RequestInit | undefined])[] = [];
  const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const path = typeof input === "string" ? input : input.toString();
    calls.push([path, init]);
    return handler(path, init);
  });

  vi.stubGlobal("fetch", fetchMock);
  return { calls };
}

function sessionWith(token: string): void {
  writeSession({
    token,
    user: { id: "u-1", email: "reader@gatepass.dev", role: "USER" },
  });
}

afterEach(() => {
  localStorage.clear();
  setUnauthorizedHandler(null);
  vi.unstubAllGlobals();
});

describe("apiRequest — D7, one place that knows about the token", () => {
  it("sends the stored JWT as an Authorization: Bearer header", async () => {
    sessionWith("token-123");
    const { calls } = stubFetch(() => jsonResponse(200, { ok: true }));

    await apiRequest("/api/bookings/me");

    const [path, init] = calls[0] ?? ["", undefined];
    expect(path).toBe("/api/bookings/me");
    expect(new Headers(init?.headers).get("Authorization")).toBe("Bearer token-123");
  });

  it("sends a JSON content type only when there is a body", async () => {
    sessionWith("token-123");
    const { calls } = stubFetch(() => jsonResponse(200, { ok: true }));

    await apiRequest("/api/bookings/me");
    await apiRequest("/api/events/1/book", { method: "POST", body: JSON.stringify({ tickets: 1 }) });

    const [first, second] = calls;
    expect(new Headers(first?.[1]?.headers).get("Content-Type")).toBeNull();
    expect(new Headers(second?.[1]?.headers).get("Content-Type")).toBe("application/json");
  });

  it("turns a guard 401 into one redirect signal, not one per parallel request", async () => {
    const handler = vi.fn();
    setUnauthorizedHandler(handler);
    stubFetch(() =>
      jsonResponse(401, {
        error: { code: "NOT_AUTHENTICATED", message: "Your session is not valid. Sign in again." },
      }),
    );

    const first = apiRequest("/api/bookings/me");
    const second = apiRequest("/api/events/mine");

    await expect(first).rejects.toBeInstanceOf(ApiError);
    await expect(second).rejects.toMatchObject({ status: 401, code: "NOT_AUTHENTICATED" });
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it("keeps a failed login on the form: INVALID_CREDENTIALS is not a session expiry", async () => {
    const handler = vi.fn();
    setUnauthorizedHandler(handler);
    stubFetch(() =>
      jsonResponse(401, {
        error: { code: "INVALID_CREDENTIALS", message: "Invalid email or password." },
      }),
    );

    await expect(
      apiRequest("/api/auth/login", { method: "POST", body: JSON.stringify({}) }),
    ).rejects.toMatchObject({ status: 401, code: "INVALID_CREDENTIALS" });
    expect(handler).not.toHaveBeenCalled();
  });

  it("surfaces the fields a validation error names", async () => {
    stubFetch(() =>
      jsonResponse(400, {
        error: {
          code: "VALIDATION",
          message: "password must be at least 8 characters.",
          fields: { password: "must be at least 8 characters" },
        },
      }),
    );

    await expect(apiRequest("/api/auth/register", { method: "POST", body: "{}" })).rejects.toMatchObject(
      { status: 400, code: "VALIDATION", fields: { password: "must be at least 8 characters" } },
    );
  });
});
