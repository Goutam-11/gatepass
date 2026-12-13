import { createServer, type Server } from "node:http";
import { once } from "node:events";
import express from "express";
import { afterEach, beforeAll, afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import { createApp } from "../../src/app.js";
import { registerEventRouter } from "../../src/events/routes.js";
import type { EventRecord } from "../../src/events/types.js";
import { fixedClock } from "../../src/lib/clock.js";
import { signAccessToken } from "../../src/lib/tokens.js";
import { FakeEventRepository } from "../support/fakeEvents.js";
import { FakeUserRepository } from "../support/fakeUsers.js";

const SECRET = "unit-test-secret-that-is-long-enough";
const NOW = fixedClock("2026-12-11T12:00:00.000Z");

type HttpResult = {
  /** Why this answer was (or was not) served from the Worker cache. */
  cache?: string | null;
  status: number;
  body: Record<string, unknown> | null;
  /** The directive the route chose; `null` when the route sets none. */
  cacheControl: string | null;
};

type Call = {
  token?: string;
  body?: unknown;
  /** Overrides the app's server; the cache specs run their own. */
  base?: string;
};

let server: Server;
let baseUrl: string;
let events: FakeEventRepository;

let tokenOrganizerA: string;
let tokenOrganizerB: string;
let tokenUser: string;
let tokenAdmin: string;

let eventA: EventRecord;
let eventB: EventRecord;
let pastEvent: EventRecord;

async function call(method: string, path: string, options: Call = {}): Promise<HttpResult> {
  const headers: Record<string, string> = {};
  if (options.token !== undefined) {
    headers.authorization = `Bearer ${options.token}`;
  }
  if (options.body !== undefined) {
    headers["content-type"] = "application/json";
  }

  const response = await fetch(`${options.base ?? baseUrl}${path}`, {
    method,
    headers,
    ...(options.body === undefined ? {} : { body: JSON.stringify(options.body) }),
  });

  const text = await response.text();

  return {
    status: response.status,
    body: text.length === 0 ? null : (JSON.parse(text) as Record<string, unknown>),
    cacheControl: response.headers.get("cache-control"),
  cache: response.headers.get("x-gatepass-cache"),
  };
}

const errorCode = (result: HttpResult): unknown =>
  (result.body as { error?: { code?: unknown } } | null)?.error?.code;

function createBody(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    code: "GP-NEW-EVENT",
    name: "Newly Minted",
    venue: "Jawahar Kala Kendra, Jaipur",
    category: "concert",
    startsAt: "2027-06-01T13:30:00.000Z",
    pricePaise: 149900,
    seatsTotal: 240,
    ...overrides,
  };
}

/** One snapshot of the event fields an attacker must not be able to move. */
function snapshot(event: (typeof events.rows)[number]) {
  return { ...event };
}

type StoredResponse = { status: number; headers: Record<string, string>; body: string };

/**
 * Stands in for `caches.default`. The real Cache API returns a *fresh*
 * Response for every match, so this stores a copy — a body can only be read
 * once, and a fake that stored the live Response would pass the first hit and
 * throw on the second.
 */
class FakeHttpCache {
  private readonly entries = new Map<string, StoredResponse>();
  matchCalls = 0;
  putCalls = 0;
  readonly matchKeys: string[] = [];
  readonly putKeys: string[] = [];

  async match(key: string): Promise<Response | undefined> {
    this.matchCalls += 1;
    this.matchKeys.push(key);
    const stored = this.entries.get(key);

    return stored === undefined
      ? undefined
      : new Response(stored.body, { status: stored.status, headers: stored.headers });
  }

  async put(key: string, response: Response): Promise<void> {
    this.putCalls += 1;
    this.putKeys.push(key);
    this.entries.set(key, {
      status: response.status,
      headers: Object.fromEntries(response.headers.entries()),
      body: await response.text(),
    });
  }

  reset(): void {
    this.entries.clear();
    this.matchCalls = 0;
    this.putCalls = 0;
    this.matchKeys.length = 0;
    this.putKeys.length = 0;
  }
}

beforeAll(async () => {
  events = new FakeEventRepository();

  server = createServer(
    createApp({
      databaseUrl: "",
      jwtSecret: SECRET,
      users: new FakeUserRepository(),
      events,
      clock: NOW,
    }),
  ).listen(0);
  await once(server, "listening");

  const address = server.address();
  if (address === null || typeof address === "string") {
    throw new Error("expected a TCP address");
  }
  baseUrl = `http://127.0.0.1:${address.port}`;

  tokenOrganizerA = await signAccessToken(
    { id: "organizer-a", role: "ORGANIZER", email: "a@gatepass.test" },
    SECRET,
  );
  tokenOrganizerB = await signAccessToken(
    { id: "organizer-b", role: "ORGANIZER", email: "b@gatepass.test" },
    SECRET,
  );
  tokenUser = await signAccessToken(
    { id: "user-1", role: "USER", email: "u@gatepass.test" },
    SECRET,
  );
  tokenAdmin = await signAccessToken(
    { id: "admin-1", role: "ADMIN", email: "admin@gatepass.test" },
    SECRET,
  );
});

afterAll(async () => {
  server.closeAllConnections();
  await new Promise<void>((resolve, reject) => {
    server.close((error) => (error === undefined ? resolve() : reject(error)));
  });
});

beforeEach(() => {
  events.rows.length = 0;
  events.createCalls = 0;
  events.updateCalls = 0;
  events.addSeatsCalls = 0;
  events.findByIdCalls = 0;
  events.blockedByBookings = false;

  eventA = events.seed({
    code: "GP-A-ONE",
    name: "Alpha Neon",
    venue: "Jawahar Kala Kendra, Jaipur",
    category: "concert",
    startsAt: new Date("2027-02-01T00:00:00.000Z"),
    pricePaise: 100000,
    organizerId: "organizer-a",
  });
  eventB = events.seed({
    code: "GP-B-ONE",
    name: "Bravo Beats",
    venue: "NSCI Dome, Mumbai",
    category: "conference",
    startsAt: new Date("2027-02-02T00:00:00.000Z"),
    pricePaise: 200000,
    organizerId: "organizer-b",
  });
  pastEvent = events.seed({
    code: "GP-PAST",
    name: "Yesterday Fest",
    startsAt: new Date("2026-01-01T00:00:00.000Z"),
    organizerId: "organizer-a",
  });
});

describe("POST /api/events", () => {
  it("returns 201 and takes the organizer from the token", async () => {
    const result = await call("POST", "/api/events", {
      token: tokenOrganizerA,
      body: createBody({ code: " gp-new-event ", organizerId: "someone-else" }),
    });

    expect(result.status).toBe(201);
    expect(result.body).toMatchObject({
      code: "GP-NEW-EVENT",
      organizerId: "organizer-a",
      seatsTotal: 240,
      seatsAvailable: 240,
      currency: "INR",
    });
  });

  it("answers 409 on a case-only duplicate code", async () => {
    expect(eventA.code).toBe("GP-A-ONE");

    const result = await call("POST", "/api/events", {
      token: tokenOrganizerA,
      body: createBody({ code: "gp-a-one" }),
    });

    expect(result.status).toBe(409);
    expect(errorCode(result)).toBe("EVENT_CODE_TAKEN");
  });

  it("answers 400 with the offending field in the map", async () => {
    // Validation reports the first failing field in document order, so each
    // case breaks exactly one field and asserts the map names it.
    const pastDate = await call("POST", "/api/events", {
      token: tokenOrganizerA,
      body: createBody({ startsAt: "2026-01-01T00:00:00.000Z" }),
    });
    const negativePrice = await call("POST", "/api/events", {
      token: tokenOrganizerA,
      body: createBody({ pricePaise: -1 }),
    });

    expect(pastDate.status).toBe(400);
    expect(pastDate.body).toMatchObject({
      error: { code: "VALIDATION", fields: { startsAt: expect.any(String) } },
    });
    expect(negativePrice.status).toBe(400);
    expect(negativePrice.body).toMatchObject({
      error: { code: "VALIDATION", fields: { pricePaise: expect.any(String) } },
    });
  });

  it("answers 401 without a token and 403 for a USER", async () => {
    const anonymous = await call("POST", "/api/events", { body: createBody() });
    const user = await call("POST", "/api/events", { token: tokenUser, body: createBody() });

    expect(anonymous.status).toBe(401);
    expect(errorCode(anonymous)).toBe("NOT_AUTHENTICATED");
    expect(user.status).toBe(403);
    expect(errorCode(user)).toBe("FORBIDDEN");
  });

  it("lets a platform ADMIN publish", async () => {
    const result = await call("POST", "/api/events", {
      token: tokenAdmin,
      body: createBody({ code: "GP-ADMIN-ONE" }),
    });

    expect(result.status).toBe(201);
    expect(result.body).toMatchObject({ organizerId: "admin-1" });
  });

  it("returns the event's city on the created row, with no token for it", async () => {
    const result = await call("POST", "/api/events", {
      token: tokenOrganizerA,
      body: createBody({ code: "GP-CITY-ONE", city: "Udaipur" }),
    });

    // The city is data the dashboard filters on, so it has to survive the
    // validation → persistence → response path, not just exist in the schema.
    expect(result.status).toBe(201);
    expect(result.body).toMatchObject({ code: "GP-CITY-ONE", city: "Udaipur" });
  });
});

describe("GET /api/events", () => {
  it("is public and returns the page envelope, upcoming only", async () => {
    const result = await call("GET", "/api/events");

    expect(result.status).toBe(200);
    expect(result.body).toMatchObject({
      meta: { page: 1, pageSize: 12, total: 2 },
    });

    const codes = (result.body?.data as { code: string }[]).map((row) => row.code);
    expect(codes).toEqual(["GP-A-ONE", "GP-B-ONE"]);
  });

  it("never exposes the owner's address on the public list, even to an admin", async () => {
    const result = await call("GET", "/api/events", { token: tokenAdmin });

    // `organizerId` is the contract; the address is console-only. A customer
    // has no business with it, and an admin token does not turn this into a
    // console — /events/mine is the console.
    expect(result.status).toBe(200);
    const rows = result.body?.data as Record<string, unknown>[];
    expect(rows).not.toHaveLength(0);
    for (const row of rows) {
      expect(Object.hasOwn(row, "organizerEmail"), String(row.code)).toBe(false);
    }
  });

  it("accepts the same filters as search", async () => {
    const result = await call("GET", "/api/events?q=bravo&category=conference&minPrice=150000");

    expect(result.status).toBe(200);
    expect((result.body?.data as { code: string }[]).map((row) => row.code)).toEqual(["GP-B-ONE"]);
  });

  it("filters by city exactly and case-insensitively", async () => {
    const jaipur = await call("GET", "/api/events?city=jaipur");
    const mumbai = await call("GET", "/api/events?city=MUMBAI");
    const nowhere = await call("GET", "/api/events?city=Pune");

    expect(jaipur.status).toBe(200);
    expect((jaipur.body?.data as { code: string }[]).map((row) => row.code)).toEqual(["GP-A-ONE"]);
    expect((mumbai.body?.data as { code: string }[]).map((row) => row.code)).toEqual(["GP-B-ONE"]);
    // Not a `contains`: the filter is the city, not a fragment of one.
    expect(nowhere.body).toMatchObject({ data: [], meta: { total: 0 } });
  });

  it("combines the city with every other filter, and treats empty as no filter", async () => {
    const combined = await call("GET", "/api/events?city=jaipur&category=concert&q=neon");
    const contradiction = await call("GET", "/api/events?city=jaipur&category=conference");
    const blank = await call("GET", "/api/events?city=%20");

    expect((combined.body?.data as { code: string }[]).map((row) => row.code)).toEqual([
      "GP-A-ONE",
    ]);
    expect(contradiction.body).toMatchObject({ data: [], meta: { total: 0 } });
    expect(blank.body).toMatchObject({ meta: { total: 2 } });
  });

  it("narrows a matching q with the other filters instead of ignoring them", async () => {
    // q=bravo matches one event, so a passing first assertion proves nothing
    // about the other filters; these two only pass if they are applied.
    const wrongCategory = await call("GET", "/api/events?q=bravo&category=concert");
    const tooExpensive = await call("GET", "/api/events?q=bravo&minPrice=250001");

    expect(wrongCategory.body).toMatchObject({ data: [], meta: { total: 0 } });
    expect(tooExpensive.body).toMatchObject({ data: [], meta: { total: 0 } });
  });

  it("clamps pageSize and a page beyond the end", async () => {
    const oversized = await call("GET", "/api/events?pageSize=100");
    const beyond = await call("GET", "/api/events?page=99&pageSize=1");

    expect(oversized.body).toMatchObject({ meta: { pageSize: 48 } });
    expect(beyond.body).toMatchObject({ meta: { page: 2, pageSize: 1 } });
    expect((beyond.body?.data as { code: string }[]).map((row) => row.code)).toEqual(["GP-B-ONE"]);
  });

  it("reads a zero pageSize and a negative page as their fallbacks", async () => {
    const zeroSize = await call("GET", "/api/events?pageSize=0");
    const negativePage = await call("GET", "/api/events?page=-4");

    expect(zeroSize.body).toMatchObject({ meta: { pageSize: 12 } });
    expect(negativePage.body).toMatchObject({ meta: { page: 1 } });
  });

  it("answers 400, not 500, for a filter bound Postgres cannot store", async () => {
    const result = await call("GET", "/api/events/search?minPrice=9999999999");

    expect(result.status).toBe(400);
    expect(result.body).toMatchObject({
      error: { code: "VALIDATION", fields: { minPrice: expect.any(String) } },
    });
  });

  it("answers 400 for an unparseable filter", async () => {
    const result = await call("GET", "/api/events?category=rave");

    expect(result.status).toBe(400);
    expect(result.body).toMatchObject({ error: { code: "VALIDATION", fields: { category: expect.any(String) } } });
  });
});

describe("GET /api/events/search", () => {
  it("resolves each filter from the query string", async () => {
    const cases: { query: string; codes: string[] }[] = [
      // q is a case-insensitive contains over name OR venue.
      { query: "q=NEON", codes: ["GP-A-ONE"] },
      { query: "q=jaipur", codes: ["GP-A-ONE"] },
      { query: "venue=mumbai", codes: ["GP-B-ONE"] },
      { query: "category=conference", codes: ["GP-B-ONE"] },
      { query: "from=2027-02-02T00:00:00.000Z&to=2027-02-02T00:00:00.000Z", codes: ["GP-B-ONE"] },
      { query: "from=2027-02-01T00:00:00.000Z", codes: ["GP-A-ONE", "GP-B-ONE"] },
      { query: "minPrice=150000&maxPrice=250000", codes: ["GP-B-ONE"] },
      { query: "maxPrice=100000", codes: ["GP-A-ONE"] },
    ];

    for (const { query, codes } of cases) {
      const result = await call("GET", `/api/events/search?${query}`);
      expect(result.status, query).toBe(200);
      expect((result.body?.data as { code: string }[]).map((row) => row.code), query).toEqual(codes);
    }
  });

  it("combines every filter into one result", async () => {
    const result = await call(
      "GET",
      "/api/events/search?q=bravo&venue=mumbai&city=Mumbai&category=conference&from=2027-02-01T00:00:00.000Z&to=2027-02-28T00:00:00.000Z&minPrice=100000&maxPrice=300000",
    );

    expect(result.status).toBe(200);
    expect((result.body?.data as { code: string }[]).map((row) => row.code)).toEqual(["GP-B-ONE"]);
  });

  it("filters the search by city too", async () => {
    const result = await call("GET", "/api/events/search?city=Jaipur");

    expect(result.status).toBe(200);
    expect((result.body?.data as { code: string }[]).map((row) => row.code)).toEqual(["GP-A-ONE"]);
  });
});

describe("GET /api/events/mine", () => {
  it("returns the caller's events, past ones included", async () => {
    const result = await call("GET", "/api/events/mine", { token: tokenOrganizerA });

    expect(result.status).toBe(200);
    expect((result.body?.data as { code: string }[]).map((row) => row.code)).toEqual([
      "GP-PAST",
      "GP-A-ONE",
    ]);
    expect(result.body).toMatchObject({ meta: { total: 2 } });
  });

  it("answers 401 without a token", async () => {
    const result = await call("GET", "/api/events/mine");

    expect(result.status).toBe(401);
    expect(errorCode(result)).toBe("NOT_AUTHENTICATED");
  });

  it("returns every organizer's events to an ADMIN", async () => {
    const result = await call("GET", "/api/events/mine", { token: tokenAdmin });

    // An admin may edit and delete any event (D11), so the console that lists
    // what they can manage has to list every event, not the (empty) set they own.
    expect(result.status).toBe(200);
    expect((result.body?.data as { code: string }[]).map((row) => row.code)).toEqual([
      "GP-PAST",
      "GP-A-ONE",
      "GP-B-ONE",
    ]);
    expect(result.body).toMatchObject({ meta: { total: 3 } });
  });

  it("labels an ADMIN's rows with each event's owner", async () => {
    const result = await call("GET", "/api/events/mine", { token: tokenAdmin });

    const rows = result.body?.data as { code: string; organizerEmail?: string }[];
    expect(rows.find((row) => row.code === "GP-A-ONE")?.organizerEmail).toBe(
      "a@gatepass.test",
    );
    expect(rows.find((row) => row.code === "GP-B-ONE")?.organizerEmail).toBe(
      "b@gatepass.test",
    );
    // Every row, not just the ones the admin happens not to own.
    expect(rows.every((row) => typeof row.organizerEmail === "string")).toBe(true);
  });

  it("leaves the owner's address out of an ORGANIZER's rows", async () => {
    const result = await call("GET", "/api/events/mine", { token: tokenOrganizerA });

    const rows = result.body?.data as Record<string, unknown>[];
    expect(rows).toHaveLength(2);
    for (const row of rows) {
      // Absent, not null and not "": the field exists only on the admin path.
      expect(Object.hasOwn(row, "organizerEmail"), String(row.code)).toBe(false);
    }
  });
});

describe("GET /api/events/:id", () => {
  it("is public and returns the event itself for a known id", async () => {
    const result = await call("GET", `/api/events/${eventA.id}`);

    expect(result.status).toBe(200);
    expect(result.body).toMatchObject({
      id: eventA.id,
      code: "GP-A-ONE",
      name: "Alpha Neon",
      venue: "Jawahar Kala Kendra, Jaipur",
      category: "concert",
      pricePaise: 100000,
      currency: "INR",
      seatsTotal: eventA.seatsTotal,
      seatsAvailable: eventA.seatsAvailable,
      organizerId: "organizer-a",
    });
    // A read, not a page: the body is the event, not `{ data, meta }`.
    expect(result.body).not.toHaveProperty("data");
  });

  it("answers 404 in the shared envelope for an unknown id", async () => {
    const result = await call("GET", "/api/events/00000000-0000-4000-8000-000000000000");

    // One event 404 code for the whole resource: the same helper PUT and DELETE
    // use, so a caller can branch on one code whichever verb it sent. There is
    // no separate EVENT_NOT_FOUND, and inventing one here would change the
    // existing routes' pinned codes.
    expect(result.status).toBe(404);
    expect(result.body).toEqual({
      error: { code: "NOT_FOUND", message: "No such event." },
    });
  });

  it("answers 404 for a malformed id without reaching the store", async () => {
    const result = await call("GET", "/api/events/does-not-exist");

    expect(result.status).toBe(404);
    expect(result.body).toEqual({
      error: { code: "NOT_FOUND", message: "No such event." },
    });
    // The deployed Worker answered this path with a 500 INTERNAL_ERROR: the
    // non-uuid reached Postgres and the driver raised before findById could
    // return null. The fake answered null, which is why the unit suite missed it.
    expect(events.findByIdCalls).toBe(0);
  });

  it("still returns a sold-out event: the seat count is the reader's business", async () => {
    const soldOut = events.seed({ code: "GP-SOLD-OUT", seatsTotal: 50, seatsAvailable: 0 });

    const result = await call("GET", `/api/events/${soldOut.id}`);

    expect(result.status).toBe(200);
    expect(result.body).toMatchObject({
      code: "GP-SOLD-OUT",
      seatsTotal: 50,
      seatsAvailable: 0,
    });
  });

  it("still returns an event that has already started", async () => {
    const result = await call("GET", `/api/events/${pastEvent.id}`);

    expect(result.status).toBe(200);
    expect(result.body).toMatchObject({ code: "GP-PAST", startsAt: "2026-01-01T00:00:00.000Z" });
  });

  it("never exposes the owner's address on the by-id read, even to an admin", async () => {
    const result = await call("GET", `/api/events/${eventA.id}`, { token: tokenAdmin });

    // The read is public; presenting it with an admin token must not widen the
    // shape any more than the token widens the route.
    expect(result.status).toBe(200);
    expect(result.body).not.toHaveProperty("organizerEmail");
    expect(Object.hasOwn(result.body ?? {}, "organizerEmail")).toBe(false);
  });

  it("does not shadow /search or /mine with the id parameter", async () => {
    const search = await call("GET", "/api/events/search?q=neon");
    const mine = await call("GET", "/api/events/mine", { token: tokenOrganizerA });

    expect(search.status).toBe(200);
    expect((search.body?.data as { code: string }[]).map((row) => row.code)).toEqual(["GP-A-ONE"]);
    expect(mine.status).toBe(200);
    expect((mine.body?.data as { code: string }[]).map((row) => row.code)).toEqual([
      "GP-PAST",
      "GP-A-ONE",
    ]);
  });
});

describe("PUT /api/events/:id", () => {
  it("lets the owner apply a partial update", async () => {
    const result = await call("PUT", `/api/events/${eventA.id}`, {
      token: tokenOrganizerA,
      body: { name: "Alpha Neon (Encore)" },
    });

    expect(result.status).toBe(200);
    expect(result.body).toMatchObject({
      name: "Alpha Neon (Encore)",
      code: "GP-A-ONE",
      venue: eventA.venue,
      pricePaise: eventA.pricePaise,
      seatsTotal: eventA.seatsTotal,
      seatsAvailable: eventA.seatsAvailable,
    });
  });

  it("re-derives the city when the venue moves, and takes one when it is sent", async () => {
    const moved = await call("PUT", `/api/events/${eventA.id}`, {
      token: tokenOrganizerA,
      body: { venue: "NSCI Dome, Mumbai" },
    });

    expect(moved.status).toBe(200);
    expect(moved.body).toMatchObject({ venue: "NSCI Dome, Mumbai", city: "Mumbai" });

    const named = await call("PUT", `/api/events/${eventA.id}`, {
      token: tokenOrganizerA,
      body: { venue: "Kamani Auditorium, Delhi", city: "New Delhi" },
    });

    expect(named.body).toMatchObject({ venue: "Kamani Auditorium, Delhi", city: "New Delhi" });
  });

  it("answers 400 for an invalid partial body", async () => {
    const pastDate = await call("PUT", `/api/events/${eventA.id}`, {
      token: tokenOrganizerA,
      body: { startsAt: "2020-01-01T00:00:00.000Z" },
    });
    const seats = await call("PUT", `/api/events/${eventA.id}`, {
      token: tokenOrganizerA,
      body: { seatsTotal: 500 },
    });

    expect(pastDate.status).toBe(400);
    expect(pastDate.body).toMatchObject({ error: { fields: { startsAt: expect.any(String) } } });
    expect(seats.status).toBe(400);
    expect(seats.body).toMatchObject({ error: { fields: { seatsTotal: expect.any(String) } } });
  });

  it("answers 404 for an unknown event", async () => {
    const result = await call("PUT", "/api/events/00000000-0000-0000-0000-000000000000", {
      token: tokenOrganizerA,
      body: { name: "Nowhere" },
    });

    expect(result.status).toBe(404);
    expect(errorCode(result)).toBe("NOT_FOUND");
  });

  it("answers 404 for a malformed id without reaching the store", async () => {
    const result = await call("PUT", "/api/events/does-not-exist", {
      token: tokenOrganizerA,
      body: { name: "Nowhere" },
    });

    expect(result.status).toBe(404);
    expect(result.body).toEqual({
      error: { code: "NOT_FOUND", message: "No such event." },
    });
    // The same defect the by-id GET had: the raw string reached Postgres and
    // became a `uuid` cast error the 500 handler swallowed. The fake answers
    // null for any id, so only the store counter can catch it.
    expect(events.findByIdCalls).toBe(0);
    expect(events.updateCalls).toBe(0);
  });
});

describe("DELETE /api/events/:id", () => {
  it("lets the owner delete their event", async () => {
    const result = await call("DELETE", `/api/events/${eventA.id}`, { token: tokenOrganizerA });

    expect(result.status).toBe(204);
    expect(result.body).toBeNull();
    expect(events.rows.map((row) => row.code)).not.toContain("GP-A-ONE");
  });

  it("answers 404 for an unknown event", async () => {
    const result = await call("DELETE", "/api/events/00000000-0000-0000-0000-000000000000", {
      token: tokenOrganizerA,
    });

    expect(result.status).toBe(404);
  });

  it("answers 404 for a malformed id without reaching the store", async () => {
    const result = await call("DELETE", "/api/events/does-not-exist", { token: tokenOrganizerA });

    expect(result.status).toBe(404);
    expect(result.body).toEqual({
      error: { code: "NOT_FOUND", message: "No such event." },
    });
    expect(events.findByIdCalls).toBe(0);
  });

  it("answers 409 EVENT_HAS_BOOKINGS when the event has been booked", async () => {
    events.blockedByBookings = true;

    const result = await call("DELETE", `/api/events/${eventA.id}`, { token: tokenOrganizerA });

    expect(result.status).toBe(409);
    expect(errorCode(result)).toBe("EVENT_HAS_BOOKINGS");
    expect(events.rows.map((row) => row.code)).toContain("GP-A-ONE");
  });

  it("answers 404 on a second delete rather than 500", async () => {
    await call("DELETE", `/api/events/${eventA.id}`, { token: tokenOrganizerA });

    const again = await call("DELETE", `/api/events/${eventA.id}`, { token: tokenOrganizerA });

    expect(again.status).toBe(404);
    expect(errorCode(again)).toBe("NOT_FOUND");
  });
});

describe("POST /api/events/:id/add-seats", () => {
  it("raises both counters for the owner", async () => {
    const result = await call("POST", `/api/events/${eventA.id}/add-seats`, {
      token: tokenOrganizerA,
      body: { seats: 25 },
    });

    expect(result.status).toBe(200);
    expect(result.body).toMatchObject({ seatsTotal: 125, seatsAvailable: 125 });
  });

  it("answers 400 for a nonsense count", async () => {
    const result = await call("POST", `/api/events/${eventA.id}/add-seats`, {
      token: tokenOrganizerA,
      body: { seats: 0 },
    });

    expect(result.status).toBe(400);
    expect(result.body).toMatchObject({ error: { code: "VALIDATION", fields: { seats: expect.any(String) } } });
  });

  it("answers 404 for a malformed id without reaching the store", async () => {
    const result = await call("POST", "/api/events/does-not-exist/add-seats", {
      token: tokenOrganizerA,
      body: { seats: 5 },
    });

    expect(result.status).toBe(404);
    expect(result.body).toEqual({
      error: { code: "NOT_FOUND", message: "No such event." },
    });
    expect(events.findByIdCalls).toBe(0);
    expect(events.addSeatsCalls).toBe(0);
  });
});

/**
 * The catalogue is public and identical for every reader, so a shared cache may
 * hold it for half a minute; everything scoped to a caller or that changes the
 * catalogue must not be stored by any cache. The literal values are pinned here,
 * not imported from the module, so the wire contract is the test's.
 */
describe("Cache-Control on the events routes", () => {
  const PUBLIC = "public, s-maxage=30, stale-while-revalidate=60";
  const PRIVATE = "private, no-store";

  it("lets a shared cache hold the three public reads for thirty seconds", async () => {
    const list = await call("GET", "/api/events");
    const search = await call("GET", "/api/events/search?q=neon");
    const one = await call("GET", `/api/events/${eventA.id}`);

    expect([list.status, search.status, one.status]).toEqual([200, 200, 200]);
    expect([list.cacheControl, search.cacheControl, one.cacheControl]).toEqual([
      PUBLIC,
      PUBLIC,
      PUBLIC,
    ]);
  });

  it("keeps the organizer console private and uncacheable", async () => {
    const result = await call("GET", "/api/events/mine", { token: tokenOrganizerA });

    expect(result.status).toBe(200);
    expect(result.cacheControl).toBe(PRIVATE);
  });

  it("keeps every write private and uncacheable", async () => {
    const create = await call("POST", "/api/events", {
      token: tokenOrganizerA,
      body: createBody({ code: "GP-CACHE-ONE" }),
    });
    const update = await call("PUT", `/api/events/${eventA.id}`, {
      token: tokenOrganizerA,
      body: { name: "Alpha Neon (Cached)" },
    });
    const addSeats = await call("POST", `/api/events/${eventA.id}/add-seats`, {
      token: tokenOrganizerA,
      body: { seats: 2 },
    });
    const remove = await call("DELETE", `/api/events/${eventB.id}`, { token: tokenOrganizerB });

    expect([create.status, update.status, addSeats.status, remove.status]).toEqual([
      201,
      200,
      200,
      204,
    ]);
    expect([create, update, addSeats, remove].map((result) => result.cacheControl)).toEqual([
      PRIVATE,
      PRIVATE,
      PRIVATE,
      PRIVATE,
    ]);
  });

  it("does not mark a refused write as cacheable either", async () => {
    const refused = await call("PUT", `/api/events/${eventA.id}`, {
      token: tokenOrganizerB,
      body: { name: "Hijacked" },
    });

    // The directive is set before authentication runs, so a 401/403 is covered
    // by the same rule as the success it never became.
    expect(refused.status).toBe(403);
    expect(refused.cacheControl).toBe(PRIVATE);
  });
});

/**
 * The Worker's own cache, injected so node can prove the hit. In production the
 * handler resolves `caches.default`; here the fake is the only observable. A
 * hit must not reach the repository — that is the two Neon round trips the
 * cache exists to remove.
 */
describe("the Worker's own cache on the public reads", () => {
  const cache = new FakeHttpCache();
  let cacheServer: Server;
  let cacheBaseUrl: string;

  beforeAll(async () => {
    const app = express();
    app.use(express.json());
    app.use(
      "/api/events",
      registerEventRouter({ events, secret: SECRET, clock: NOW, cache }),
    );
    // The real app maps DomainError in one middleware; the cache rule only
    // needs the status and the headers the handler already set to survive.
    app.use(
      (
        error: { status?: number; code?: string; message?: string },
        _req: express.Request,
        res: express.Response,
        _next: express.NextFunction,
      ) => {
        res.status(error.status ?? 500).json({ error: { code: error.code, message: error.message } });
      },
    );

    cacheServer = createServer(app).listen(0);
    await once(cacheServer, "listening");

    const address = cacheServer.address();
    if (address === null || typeof address === "string") {
      throw new Error("expected a TCP address");
    }
    cacheBaseUrl = `http://127.0.0.1:${address.port}`;
  });

  afterAll(async () => {
    cacheServer.closeAllConnections();
    await new Promise<void>((resolve, reject) => {
      cacheServer.close((error) => (error === undefined ? resolve() : reject(error)));
    });
  });

  beforeEach(() => {
    cache.reset();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("tells the operator whether the answer came from the cache", async () => {
    cache.reset();

    const miss = await call("GET", "/api/events", { base: cacheBaseUrl });
    expect(miss.cache).toBe("miss");

    const hit = await call("GET", "/api/events", { base: cacheBaseUrl });
    expect(hit.cache).toBe("hit");

    const bypass = await call("GET", "/api/events", { base: cacheBaseUrl, token: "a-token" });
    expect(bypass.cache).toBe("bypass");
  });

  it("serves a repeated list read from the cache without touching the repository", async () => {
    const count = vi.spyOn(events, "count");
    const page = vi.spyOn(events, "page");

    const first = await call("GET", "/api/events", { base: cacheBaseUrl });
    expect(first.status).toBe(200);
    expect(cache.putCalls).toBe(1);

    count.mockClear();
    page.mockClear();

    const second = await call("GET", "/api/events", { base: cacheBaseUrl });

    expect(second.body).toEqual(first.body);
    expect(second.cacheControl).toBe("public, s-maxage=30, stale-while-revalidate=60");
    expect(count).not.toHaveBeenCalled();
    expect(page).not.toHaveBeenCalled();
    expect(cache.matchCalls).toBe(2);
  });

  it("treats a different parameter order as the same page", async () => {
    const first = await call("GET", "/api/events?city=Jaipur&pageSize=5", {
      base: cacheBaseUrl,
    });
    expect(first.status).toBe(200);
    expect(cache.putCalls).toBe(1);

    const count = vi.spyOn(events, "count");
    const second = await call("GET", "/api/events?pageSize=5&city=Jaipur", {
      base: cacheBaseUrl,
    });

    expect(second.body).toEqual(first.body);
    expect(count).not.toHaveBeenCalled();
    expect(cache.putCalls).toBe(1);
  });

  it("serves a repeated by-id read without another findById", async () => {
    const first = await call("GET", `/api/events/${eventA.id}`, { base: cacheBaseUrl });
    expect(first.status).toBe(200);

    events.findByIdCalls = 0;
    const second = await call("GET", `/api/events/${eventA.id}`, { base: cacheBaseUrl });

    expect(second.body).toEqual(first.body);
    expect(second.cacheControl).toBe("public, s-maxage=30, stale-while-revalidate=60");
    expect(events.findByIdCalls).toBe(0);
  });

  it("neither reads nor writes the cache for a request carrying a token", async () => {
    const first = await call("GET", "/api/events", { token: tokenUser, base: cacheBaseUrl });
    const second = await call("GET", "/api/events", { token: tokenUser, base: cacheBaseUrl });

    expect([first.status, second.status]).toEqual([200, 200]);
    expect(second.body).toEqual(first.body);
    // A signed-in client may send its token even to a public read. Caching by
    // URL alone would let that response become the anonymous page, so the
    // request runs uncached and is marked private.
    expect(cache.matchCalls).toBe(0);
    expect(cache.putCalls).toBe(0);
    expect(first.cacheControl).toBe("private, no-store");
  });

  it("does not store a refused read", async () => {
    const missing = await call("GET", "/api/events/00000000-0000-4000-8000-000000000000", {
      base: cacheBaseUrl,
    });

    expect(missing.status).toBe(404);
    expect(missing.cacheControl).toBe("private, no-store");
    expect(cache.putCalls).toBe(0);
  });
});

/**
 * The single most valuable test in the submission: a second organizer with a
 * perfectly valid ORGANIZER token must be refused on the first organizer's
 * event by every mutation route, and the event must be byte-identical after.
 */
describe("IDOR — organizer B against organizer A's event", () => {
  it("gets 403 on update, add-seats and delete, and changes nothing", async () => {
    const before = snapshot(eventA);

    const update = await call("PUT", `/api/events/${eventA.id}`, {
      token: tokenOrganizerB,
      body: { name: "Hijacked", pricePaise: 1 },
    });
    const addSeats = await call("POST", `/api/events/${eventA.id}/add-seats`, {
      token: tokenOrganizerB,
      body: { seats: 5 },
    });
    const remove = await call("DELETE", `/api/events/${eventA.id}`, { token: tokenOrganizerB });

    expect([update.status, addSeats.status, remove.status]).toEqual([403, 403, 403]);
    expect([update.body, addSeats.body, remove.body].map((body) => (body?.error as { code: string }).code)).toEqual([
      "FORBIDDEN",
      "FORBIDDEN",
      "FORBIDDEN",
    ]);

    expect(events.rows.find((row) => row.id === eventA.id)).toEqual(before);
    expect(events.updateCalls).toBe(0);
    expect(events.addSeatsCalls).toBe(0);
  });

  it("is still refused when organizer B's request body is invalid", async () => {
    const result = await call("PUT", `/api/events/${eventA.id}`, {
      token: tokenOrganizerB,
      body: { seatsTotal: 1 },
    });

    expect(result.status).toBe(403);
    expect(errorCode(result)).toBe("FORBIDDEN");
  });

  it("is allowed when the platform ADMIN acts on the same event", async () => {
    const result = await call("PUT", `/api/events/${eventA.id}`, {
      token: tokenAdmin,
      body: { name: "Curated" },
    });

    expect(result.status).toBe(200);
    expect(result.body).toMatchObject({ name: "Curated", organizerId: "organizer-a" });
  });
});

describe("every protected route", () => {
  it("answers 401 without a token", async () => {
    const routes: { method: string; path: string; body?: unknown }[] = [
      { method: "POST", path: "/api/events", body: createBody() },
      { method: "GET", path: "/api/events/mine" },
      { method: "PUT", path: `/api/events/${eventA.id}`, body: { name: "x" } },
      { method: "DELETE", path: `/api/events/${eventA.id}` },
      { method: "POST", path: `/api/events/${eventA.id}/add-seats`, body: { seats: 1 } },
    ];

    for (const route of routes) {
      const result = await call(route.method, route.path, { body: route.body });
      expect(result.status, `${route.method} ${route.path}`).toBe(401);
      expect(errorCode(result), `${route.method} ${route.path}`).toBe("NOT_AUTHENTICATED");
    }
  });

  it("answers 403 for a USER everywhere a role or ownership is required", async () => {
    const routes: { method: string; path: string; body?: unknown }[] = [
      { method: "POST", path: "/api/events", body: createBody() },
      { method: "PUT", path: `/api/events/${eventA.id}`, body: { name: "x" } },
      { method: "DELETE", path: `/api/events/${eventA.id}` },
      { method: "POST", path: `/api/events/${eventA.id}/add-seats`, body: { seats: 1 } },
    ];

    for (const route of routes) {
      const result = await call(route.method, route.path, { token: tokenUser, body: route.body });
      expect(result.status, `${route.method} ${route.path}`).toBe(403);
      expect(errorCode(result), `${route.method} ${route.path}`).toBe("FORBIDDEN");
    }
  });

  it("lets a USER read their own (empty) list rather than refusing them", async () => {
    const result = await call("GET", "/api/events/mine", { token: tokenUser });

    expect(result.status).toBe(200);
    expect(result.body).toEqual({ data: [], meta: { page: 1, pageSize: 12, total: 0 } });
  });

  it("answers 401 for a token with a bad signature", async () => {
    const forged = await signAccessToken(
      { id: "organizer-a", role: "ORGANIZER", email: "a@gatepass.test" },
      "a-different-secret-entirely",
    );

    const result = await call("POST", "/api/events", { token: forged, body: createBody() });

    expect(result.status).toBe(401);
  });
});
