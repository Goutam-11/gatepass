import { afterEach, describe, expect, it, vi } from "vitest";
import { eventsApi } from "./gateway";

function stubFetch(): (readonly [string, RequestInit | undefined])[] {
  const calls: (readonly [string, RequestInit | undefined])[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      calls.push([typeof input === "string" ? input : input.toString(), init]);
      return new Response(JSON.stringify({ id: "evt_1" }), {
        status: 200,
        headers: { "content-type": "application/json" },
      });
    }),
  );

  return calls;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("eventsApi — the single-event read", () => {
  it("reads one event with GET on the event's URL", async () => {
    const calls = stubFetch();

    await eventsApi.get("evt 1");

    const [path, init] = calls[0] ?? ["", undefined];
    expect(path).toBe("/api/events/evt%201");
    // A read is a bare GET: no method override (fetch's default), no body.
    expect(init?.method ?? "GET").toBe("GET");
    expect(init?.body).toBeUndefined();
  });
});

describe("eventsApi — the organizer console's three write calls", () => {
  it("updates with PUT on the event's URL and only the provided fields", async () => {
    const calls = stubFetch();

    await eventsApi.update("evt 1", { name: "New name", pricePaise: 99900 });

    const [path, init] = calls[0] ?? ["", undefined];
    expect(path).toBe("/api/events/evt%201");
    expect(init?.method).toBe("PUT");
    expect(JSON.parse(String(init?.body))).toEqual({ name: "New name", pricePaise: 99900 });
  });

  it("adds seats with POST to the add-seats sub-resource", async () => {
    const calls = stubFetch();

    await eventsApi.addSeats("evt_1", 25);

    const [path, init] = calls[0] ?? ["", undefined];
    expect(path).toBe("/api/events/evt_1/add-seats");
    expect(init?.method).toBe("POST");
    expect(JSON.parse(String(init?.body))).toEqual({ seats: 25 });
  });

  it("deletes with DELETE on the event's URL and resolves for the 204", async () => {
    const calls: (readonly [string, RequestInit | undefined])[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        calls.push([typeof input === "string" ? input : input.toString(), init]);
        return new Response(null, { status: 204 });
      }),
    );

    await expect(eventsApi.remove("evt_1")).resolves.toBeUndefined();

    const [path, init] = calls[0] ?? ["", undefined];
    expect(path).toBe("/api/events/evt_1");
    expect(init?.method).toBe("DELETE");
  });
});
