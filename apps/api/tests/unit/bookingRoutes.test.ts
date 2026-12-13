import { createServer, type Server } from "node:http";
import { once } from "node:events";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createApp } from "../../src/app.js";
import { fixedClock } from "../../src/lib/clock.js";
import { signAccessToken } from "../../src/lib/tokens.js";
import { FakeEventRepository } from "../support/fakeEvents.js";
import { FakeUserRepository } from "../support/fakeUsers.js";
import { StubBookingRepository } from "../support/stubBookings.js";

const SECRET = "unit-test-secret-that-is-long-enough";
const NOW = fixedClock("2026-12-12T09:00:00.000Z");
const EVENT_ID = "8f14e45f-ceea-467f-a1b2-3a1f0f0c9d21";
const BOOKING_ID = "b3c9d0a1-77e2-4f18-9c33-2a5f8e1d4b66";

type HttpResult = { status: number; body: Record<string, unknown> | null; headers: Headers };

let server: Server;
let baseUrl: string;
let bookings: StubBookingRepository;
let token: string;

/**
 * The book limiter's seam. It records the key it was asked about so a test can
 * prove the budget is per user, and it can be told to refuse so the 429 branch
 * is exercised without twenty real bookings.
 */
const bookLimiter = {
  allowed: true,
  keys: [] as string[],
  async check(key: string): Promise<boolean> {
    this.keys.push(key);
    return this.allowed;
  },
};

async function call(
  method: string,
  path: string,
  options: { token?: string; body?: unknown; headers?: Record<string, string> } = {},
): Promise<HttpResult> {
  const headers: Record<string, string> = { ...options.headers };
  if (options.token !== undefined) {
    headers.authorization = `Bearer ${options.token}`;
  }
  if (options.body !== undefined) {
    headers["content-type"] = "application/json";
  }

  const response = await fetch(`${baseUrl}${path}`, {
    method,
    headers,
    ...(options.body === undefined ? {} : { body: JSON.stringify(options.body) }),
  });
  const text = await response.text();

  return {
    status: response.status,
    body: text.length === 0 ? null : (JSON.parse(text) as Record<string, unknown>),
    headers: response.headers,
  };
}

const errorCode = (result: HttpResult): unknown =>
  (result.body as { error?: { code?: unknown } } | null)?.error?.code;

beforeAll(async () => {
  bookings = new StubBookingRepository();

  server = createServer(
    createApp({
      databaseUrl: "",
      jwtSecret: SECRET,
      users: new FakeUserRepository(),
      events: new FakeEventRepository(),
      bookings,
      bookingLimiters: { book: bookLimiter },
      clock: NOW,
    }),
  ).listen(0);
  await once(server, "listening");

  const address = server.address();
  if (address === null || typeof address === "string") {
    throw new Error("expected a TCP address");
  }
  baseUrl = `http://127.0.0.1:${address.port}`;

  token = await signAccessToken({ id: "user-1", role: "USER", email: "u@gatepass.test" }, SECRET);
});

afterAll(async () => {
  server.closeAllConnections();
  await new Promise<void>((resolve, reject) => {
    server.close((error) => (error === undefined ? resolve() : reject(error)));
  });
});

beforeEach(() => {
  bookLimiter.allowed = true;
  bookLimiter.keys = [];
  bookings.bookCalls = [];
  bookings.cancelCalls = [];
  bookings.mineCalls = [];
  bookings.replayCalls = [];
  bookings.replayResult = null;
  bookings.replayMisses = 0;
  bookings.bookError = null;
  bookings.bookResult = {
    id: BOOKING_ID,
    eventId: EVENT_ID,
    eventCode: "GP-NEON-NIGHTS",
    userId: "user-1",
    tickets: 2,
    totalPaise: 299800,
    status: "confirmed",
    bookedAt: new Date("2026-12-12T09:00:00.000Z"),
    cancelledAt: null,
  };
  bookings.cancelResult = bookings.bookResult;
});

describe("POST /api/events/:id/book", () => {
  it("answers 201 with the booking, priced as a snapshot", async () => {
    const result = await call("POST", `/api/events/${EVENT_ID}/book`, {
      token,
      body: { tickets: 2 },
    });

    expect(result.status).toBe(201);
    expect(result.body).toMatchObject({
      eventId: EVENT_ID,
      eventCode: "GP-NEON-NIGHTS",
      tickets: 2,
      totalPaise: 299800,
      status: "confirmed",
      cancelledAt: null,
    });
    expect(bookings.bookCalls[0]).toMatchObject({ userId: "user-1", tickets: 2 });
  });

  it("answers 400 TICKET_LIMIT above the per-request cap", async () => {
    const result = await call("POST", `/api/events/${EVENT_ID}/book`, {
      token,
      body: { tickets: 11 },
    });

    expect(result.status).toBe(400);
    expect(errorCode(result)).toBe("TICKET_LIMIT");
  });

  it("answers 400 TICKET_INVALID_COUNT for a nonsense count", async () => {
    const result = await call("POST", `/api/events/${EVENT_ID}/book`, {
      token,
      body: { tickets: 0 },
    });

    expect(result.status).toBe(400);
    expect(errorCode(result)).toBe("TICKET_INVALID_COUNT");
  });

  it("answers 409 EVENT_NOT_BOOKABLE when no seat could be taken", async () => {
    bookings.bookResult = null;

    const result = await call("POST", `/api/events/${EVENT_ID}/book`, {
      token,
      body: { tickets: 2 },
    });

    expect(result.status).toBe(409);
    expect(errorCode(result)).toBe("EVENT_NOT_BOOKABLE");
  });

  it("answers 401 without a token", async () => {
    const result = await call("POST", `/api/events/${EVENT_ID}/book`, { body: { tickets: 2 } });

    expect(result.status).toBe(401);
    expect(errorCode(result)).toBe("NOT_AUTHENTICATED");
    // The limiter is downstream of authentication, so an anonymous request does
    // not spend anyone's booking budget.
    expect(bookLimiter.keys).toHaveLength(0);
  });

  it("spends the caller's own budget, not the address's", async () => {
    await call("POST", `/api/events/${EVENT_ID}/book`, { token, body: { tickets: 2 } });

    expect(bookLimiter.keys).toEqual(["user-1"]);
  });

  it("answers 429 RATE_LIMITED with Retry-After when the budget is spent", async () => {
    bookLimiter.allowed = false;

    const response = await fetch(`${baseUrl}/api/events/${EVENT_ID}/book`, {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${token}` },
      body: JSON.stringify({ tickets: 2 }),
    });

    expect(response.status).toBe(429);
    expect(response.headers.get("retry-after")).toBe("60");
    await expect(response.json()).resolves.toMatchObject({ error: { code: "RATE_LIMITED" } });
    // A refused attempt never reaches the statement.
    expect(bookings.bookCalls).toHaveLength(0);
  });

  it("charges an attempt even when the ticket count is invalid", async () => {
    await call("POST", `/api/events/${EVENT_ID}/book`, { token, body: { tickets: 0 } });

    expect(bookLimiter.keys).toEqual(["user-1"]);
  });
});

describe("Idempotency-Key on POST /api/events/:id/book", () => {
  const KEY = "idem-key-0001abcd";

  it("returns the booking the key already made, without booking or spending budget", async () => {
    bookings.replayResult = { ...bookings.bookResult!, id: "booking-original" };

    const result = await call("POST", `/api/events/${EVENT_ID}/book`, {
      token,
      body: { tickets: 2 },
      headers: { "idempotency-key": KEY },
    });

    expect(result.status).toBe(201);
    expect(result.body).toMatchObject({ id: "booking-original", tickets: 2 });
    expect(result.headers.get("idempotent-replay")).toBe("true");
    // The statement never runs, so seats_available cannot move, and the replay
    // costs no booking budget.
    expect(bookings.bookCalls).toHaveLength(0);
    expect(bookLimiter.keys).toHaveLength(0);
    expect(bookings.replayCalls).toEqual([{ userId: "user-1", key: KEY }]);
  });

  it("leaves a first attempt without a key exactly as it was", async () => {
    const result = await call("POST", `/api/events/${EVENT_ID}/book`, {
      token,
      body: { tickets: 2 },
    });

    expect(result.status).toBe(201);
    expect(result.headers.get("idempotent-replay")).toBeNull();
    expect(bookings.bookCalls[0]).toMatchObject({ idempotencyKey: null });
    expect(bookLimiter.keys).toEqual(["user-1"]);
  });

  it("passes a well-formed key through on a first attempt and charges it", async () => {
    const result = await call("POST", `/api/events/${EVENT_ID}/book`, {
      token,
      body: { tickets: 2 },
      headers: { "idempotency-key": KEY },
    });

    expect(result.status).toBe(201);
    expect(result.headers.get("idempotent-replay")).toBeNull();
    expect(bookings.bookCalls[0]).toMatchObject({ idempotencyKey: KEY });
    expect(bookLimiter.keys).toEqual(["user-1"]);
    expect(bookings.replayCalls).toEqual([{ userId: "user-1", key: KEY }]);
  });

  it("answers 400 VALIDATION for a malformed key, after charging the attempt", async () => {
    const result = await call("POST", `/api/events/${EVENT_ID}/book`, {
      token,
      body: { tickets: 2 },
      headers: { "idempotency-key": "short" },
    });

    expect(result.status).toBe(400);
    expect(errorCode(result)).toBe("VALIDATION");
    expect(result.body).toMatchObject({
      error: { fields: { idempotencyKey: "must be 8–255 characters" } },
    });
    // A malformed key is still an attempt: it is refused after the charge,
    // exactly as an invalid ticket count is.
    expect(bookLimiter.keys).toEqual(["user-1"]);
    expect(bookings.bookCalls).toHaveLength(0);
  });

  it("turns the losing side of a duplicate-key race into the winner's replay", async () => {
    bookings.replayMisses = 1; // the pre-charge lookup is beaten by the other request
    bookings.bookError = Object.assign(new Error("duplicate key value"), { code: "23505" });
    bookings.replayResult = { ...bookings.bookResult!, id: "booking-winner" };

    const result = await call("POST", `/api/events/${EVENT_ID}/book`, {
      token,
      body: { tickets: 2 },
      headers: { "idempotency-key": KEY },
    });

    expect(result.status).toBe(201); // never a 500
    expect(result.body).toMatchObject({ id: "booking-winner" });
    expect(result.headers.get("idempotent-replay")).toBe("true");
    expect(bookings.bookCalls).toHaveLength(1);
    expect(bookings.replayCalls).toHaveLength(2);
  });
});

describe("POST /api/bookings/:id/cancel", () => {
  it("answers 200 with the cancelled booking", async () => {
    bookings.cancelResult = {
      ...bookings.cancelResult!,
      status: "cancelled",
      cancelledAt: new Date("2026-12-12T09:05:00.000Z"),
    };

    const result = await call("POST", `/api/bookings/${BOOKING_ID}/cancel`, { token });

    expect(result.status).toBe(200);
    expect(result.body).toMatchObject({ status: "cancelled" });
    expect(bookings.cancelCalls[0]).toMatchObject({ bookingId: BOOKING_ID, userId: "user-1" });
  });

  it("answers 409 NOT_CANCELLABLE when nothing matched", async () => {
    bookings.cancelResult = null;

    const result = await call("POST", `/api/bookings/${BOOKING_ID}/cancel`, { token });

    expect(result.status).toBe(409);
    expect(errorCode(result)).toBe("NOT_CANCELLABLE");
  });

  it("answers 401 without a token", async () => {
    const result = await call("POST", `/api/bookings/${BOOKING_ID}/cancel`);

    expect(result.status).toBe(401);
  });
});

describe("GET /api/bookings/me", () => {
  it("answers the caller's page, each booking carrying its event", async () => {
    const result = await call("GET", "/api/bookings/me", { token });

    expect(result.status).toBe(200);
    expect(result.body).toMatchObject({
      meta: { page: 1, pageSize: 12, total: 1 },
      data: [
        expect.objectContaining({
          id: "booking-1",
          event: expect.objectContaining({
            code: "GP-NEON-NIGHTS",
            name: expect.any(String),
            category: "concert",
          }),
        }),
      ],
    });
    expect(bookings.mineCalls[0]).toMatchObject({ userId: "user-1" });
  });

  it("reads the page from the query", async () => {
    const result = await call("GET", "/api/bookings/me?page=2&pageSize=24", { token });

    expect(result.status).toBe(200);
    expect(result.body).toMatchObject({ meta: { page: 1, pageSize: 24 } });
    // The requested window goes out first now, and the clamped one only when it
    // came back empty; what must not change is the page the caller receives.
    expect(bookings.mineCalls.at(-1)).toMatchObject({ skip: 0, take: 24 });
  });

  it("answers 401 without a token", async () => {
    const result = await call("GET", "/api/bookings/me");

    expect(result.status).toBe(401);
  });
});
