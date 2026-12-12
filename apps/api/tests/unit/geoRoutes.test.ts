import { createServer, type Server } from "node:http";
import { once } from "node:events";
import { beforeAll, afterAll, describe, expect, it } from "vitest";
import { createApp } from "../../src/app.js";

/**
 * `/api/geo` is the Worker's own view of where the visitor is. Cloudflare sends
 * `CF-IPCountry` on every request, and `CF-IPCity` / `CF-Region` only when the
 * zone has "Add visitor location headers" enabled — so a request with none of
 * them is normal traffic, not a failure.
 *
 * The app is built with no database and no secret on purpose: this endpoint
 * reads headers and nothing else, and a public route must not need the rest of
 * the system to boot.
 */
let server: Server;
let baseUrl: string;

type HttpResult = {
  status: number;
  body: Record<string, unknown> | null;
  cacheControl: string | null;
};

async function get(path: string, headers: Record<string, string> = {}): Promise<HttpResult> {
  const response = await fetch(`${baseUrl}${path}`, { headers });
  const text = await response.text();

  return {
    status: response.status,
    body: text.length === 0 ? null : (JSON.parse(text) as Record<string, unknown>),
    cacheControl: response.headers.get("cache-control"),
  };
}

beforeAll(async () => {
  server = createServer(createApp({ databaseUrl: "" })).listen(0);
  await once(server, "listening");

  const address = server.address();
  if (address === null || typeof address === "string") {
    throw new Error("expected a TCP address");
  }
  baseUrl = `http://127.0.0.1:${address.port}`;
});

afterAll(async () => {
  server.closeAllConnections();
  await new Promise<void>((resolve, reject) => {
    server.close((error) => (error === undefined ? resolve() : reject(error)));
  });
});

describe("GET /api/geo", () => {
  it("answers 200 with three nulls when no visitor headers are present", async () => {
    const result = await get("/api/geo");

    // Not a 500 and not a 404: the answer is "this deployment does not know",
    // which is the normal state when the location headers are switched off.
    expect(result.status).toBe(200);
    expect(result.body).toEqual({ city: null, region: null, country: null });
  });

  it("reads the city, region and country Cloudflare adds, with no token", async () => {
    const result = await get("/api/geo", {
      "cf-ipcity": "Jaipur",
      "cf-region": "Rajasthan",
      "cf-ipcountry": "IN",
    });

    expect(result.status).toBe(200);
    expect(result.body).toEqual({ city: "Jaipur", region: "Rajasthan", country: "IN" });
  });

  it("answers null for the headers Cloudflare did not send", async () => {
    // The common production case: the country is on by default, the city and
    // region are opt-in.
    const result = await get("/api/geo", { "cf-ipcountry": "IN" });

    expect(result.body).toEqual({ city: null, region: null, country: "IN" });
  });

  it("caches privately for a minute", async () => {
    const result = await get("/api/geo");

    // One visitor's location must never be handed to the next one by a shared
    // cache; a minute keeps a page load's repeats off the Worker.
    expect(result.cacheControl).toBe("private, max-age=60");
  });

  it("never echoes the visitor's IP", async () => {
    const result = await get("/api/geo", {
      "cf-ipcity": "Jaipur",
      "cf-connecting-ip": "203.0.113.7",
      "x-forwarded-for": "203.0.113.7, 198.51.100.9",
    });

    // Only the three location fields leave the Worker, whichever addressing
    // headers the platform attached.
    expect(Object.keys(result.body ?? {}).sort()).toEqual(["city", "country", "region"]);
    expect(JSON.stringify(result.body)).not.toContain("203.0.113.7");
  });
});
