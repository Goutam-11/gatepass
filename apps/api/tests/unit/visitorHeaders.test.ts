import { describe, expect, it } from "vitest";
import { visitorHeaders } from "../../src/geo/visitorHeaders.js";

/**
 * `request.cf` is the Worker's own view of the visitor: Cloudflare fills
 * `city`/`region` before the `node:http` bridge flattens the request into a
 * header map, so the Worker can forward them itself on `*.workers.dev` — no
 * zone and no managed transform. This helper is the whole forwarding rule; the
 * Worker around it is an adapter.
 *
 * The two invariants the browser depends on: nothing is invented (a missing or
 * blank `cf` field adds no header, never an empty one) and nothing Cloudflare
 * already sent is overwritten.
 */

describe("visitorHeaders", () => {
  it("forwards the city and the region when Cloudflare knows both", () => {
    const headers = visitorHeaders({ city: "Mumbai", region: "Maharashtra" }, new Headers());

    expect(headers).toEqual({ "cf-ipcity": "Mumbai", "cf-region": "Maharashtra" });
  });

  it("forwards the city alone and leaves the region out entirely", () => {
    const headers = visitorHeaders({ city: "Mumbai" }, new Headers());

    // Absent, not "": the geo route reads a blank header as null, but a header
    // that does not exist cannot be mistaken for a location either way.
    expect(headers).toEqual({ "cf-ipcity": "Mumbai" });
    expect(headers).not.toHaveProperty("cf-region");
  });

  it("adds nothing when the request has no cf object", () => {
    expect(visitorHeaders(undefined, new Headers())).toEqual({});
  });

  it("adds nothing for blank or whitespace-only fields", () => {
    expect(visitorHeaders({ city: "", region: "   " }, new Headers())).toEqual({});
  });

  it("never overwrites a visitor header Cloudflare already sent", () => {
    const existing = new Headers({ "cf-ipcity": "Pune" });

    const headers = visitorHeaders({ city: "Mumbai", region: "Maharashtra" }, existing);

    expect(headers).toEqual({ "cf-region": "Maharashtra" });
    expect(existing.get("cf-ipcity")).toBe("Pune");
  });

  it("preserves an existing header whatever its casing", () => {
    const existing = new Headers({ "CF-IPCity": "Pune" });

    expect(visitorHeaders({ city: "Mumbai" }, existing)).toEqual({});
  });
});
