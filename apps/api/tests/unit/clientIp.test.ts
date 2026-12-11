import type { Request } from "express";
import { describe, expect, it } from "vitest";
import { clientIpOf } from "../../src/lib/rateLimit.js";

function requestFrom(header: string | undefined, ip: string | undefined): Request {
  return {
    header: (name: string) => (name.toLowerCase() === "cf-connecting-ip" ? header : undefined),
    ip,
  } as unknown as Request;
}

describe("clientIpOf", () => {
  it("prefers the Cloudflare client IP header", () => {
    expect(clientIpOf(requestFrom("203.0.113.9", "10.0.0.4"))).toBe("203.0.113.9");
  });

  it("falls back to the socket address", () => {
    expect(clientIpOf(requestFrom(undefined, "10.0.0.4"))).toBe("10.0.0.4");
  });

  it("uses a stable placeholder when no address is known", () => {
    expect(clientIpOf(requestFrom(undefined, undefined))).toBe("unknown");
  });

  it("ignores an empty Cloudflare header", () => {
    expect(clientIpOf(requestFrom("", "10.0.0.4"))).toBe("10.0.0.4");
  });
});
