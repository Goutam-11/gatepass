import { afterEach, describe, expect, it } from "vitest";
import { normaliseCacheKey, resolveHttpCache, type HttpCache } from "../../src/lib/httpCache.js";

function fakeCache(): HttpCache {
  return {
    match: async () => undefined,
    put: async () => {},
  };
}

afterEach(() => {
  delete (globalThis as { caches?: unknown }).caches;
});

describe("normaliseCacheKey", () => {
  it("sorts query parameter names so two spellings of one page share an entry", () => {
    expect(normaliseCacheKey("https://api.test/api/events?pageSize=5&city=Jaipur")).toBe(
      "https://api.test/api/events?city=Jaipur&pageSize=5",
    );
  });

  it("normalises the scheme, host, default port and form encoding", () => {
    // A URL's authority is case-insensitive, :443 is the default for https, and
    // `+` and `%20` are two encodings of the same space in a query.
    expect(normaliseCacheKey("HTTPS://API.TEST:443/api/events?q=hello%20world")).toBe(
      "https://api.test/api/events?q=hello+world",
    );
    expect(normaliseCacheKey("https://api.test/api/events?q=hello+world")).toBe(
      "https://api.test/api/events?q=hello+world",
    );
  });

  it("drops trailing slashes, because Express routes both to the same handler", () => {
    expect(normaliseCacheKey("https://api.test/api/events/")).toBe(
      normaliseCacheKey("https://api.test/api/events"),
    );
    expect(normaliseCacheKey("https://api.test/api/events/search/?q=neon")).toBe(
      normaliseCacheKey("https://api.test/api/events/search?q=neon"),
    );
    expect(normaliseCacheKey("https://api.test/")).toBe("https://api.test/");
  });

  it("drops an empty query marker rather than keeping a different key", () => {
    expect(normaliseCacheKey("https://api.test/api/events?")).toBe(
      "https://api.test/api/events",
    );
  });

  it("keeps distinct pages apart", () => {
    const list = normaliseCacheKey("https://api.test/api/events");
    const search = normaliseCacheKey("https://api.test/api/events/search");
    const one = normaliseCacheKey("https://api.test/api/events/one");

    expect(new Set([list, search, one]).size).toBe(3);
  });

  it("does not drop a parameter: every filter changes the page", () => {
    const all = normaliseCacheKey("https://api.test/api/events");
    const filtered = normaliseCacheKey("https://api.test/api/events?city=Jaipur");

    expect(filtered).not.toBe(all);
  });

  it("keeps repeated parameters in their original order", () => {
    // Sorting by name only: repeated names can be order-significant, so the
    // values are left as the client sent them.
    expect(
      normaliseCacheKey("https://api.test/api/events?tag=a&tag=b&city=Jaipur"),
    ).toBe(normaliseCacheKey("https://api.test/api/events?city=Jaipur&tag=a&tag=b"));
    expect(normaliseCacheKey("https://api.test/api/events?tag=a&tag=b")).not.toBe(
      normaliseCacheKey("https://api.test/api/events?tag=b&tag=a"),
    );
  });
});

describe("resolveHttpCache", () => {
  it("prefers the cache injected by the caller", () => {
    const injected = fakeCache();

    expect(resolveHttpCache(injected)).toBe(injected);
  });

  it("falls back to the Worker's own cache when none is injected", () => {
    const platform = fakeCache();
    Object.defineProperty(globalThis, "caches", {
      configurable: true,
      value: { default: platform },
    });

    expect(resolveHttpCache()).toBe(platform);
  });

  it("answers null under node, where there is no caches global", () => {
    // vitest runs in node, which is why the handler must run uncached rather
    // than throw before the first request.
    expect(resolveHttpCache()).toBeNull();
  });
});
