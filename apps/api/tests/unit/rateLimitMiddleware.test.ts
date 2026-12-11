import { createServer, type Server } from "node:http";
import { once } from "node:events";
import express from "express";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  clientIpOf,
  createMemoryRateLimiter,
  rateLimit,
  type RateLimiter,
} from "../../src/lib/rateLimit.js";

type Running = { server: Server; baseUrl: string };

const servers: Server[] = [];

async function start(
  limiter: RateLimiter,
  message = "Too many attempts. Try again later.",
): Promise<Running> {
  const app = express();
  app.use(rateLimit({ limiter, keyOf: clientIpOf, message }));
  app.use((_req, res) => {
    res.json({ ok: true });
  });

  const server = createServer(app).listen(0, "127.0.0.1");
  servers.push(server);
  await once(server, "listening");

  const address = server.address();
  if (address === null || typeof address === "string") {
    throw new Error("expected a TCP address");
  }

  return { server, baseUrl: `http://127.0.0.1:${address.port}` };
}

afterEach(async () => {
  vi.restoreAllMocks();
  await Promise.all(
    servers.splice(0).map((server) => {
      server.closeAllConnections();
      return new Promise<void>((resolve, reject) => {
        server.close((error) => (error === undefined ? resolve() : reject(error)));
      });
    }),
  );
});

describe("rateLimit middleware", () => {
  it("passes an allowed request through", async () => {
    const { baseUrl } = await start({ check: async () => true });

    const response = await fetch(baseUrl);

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({ ok: true });
  });

  it("answers a rejected request with 429, a RATE_LIMITED envelope and Retry-After", async () => {
    const { baseUrl } = await start({ check: async () => false }, "Too many attempts.");

    const response = await fetch(baseUrl);

    expect(response.status).toBe(429);
    const retryAfter = Number(response.headers.get("retry-after"));
    expect(Number.isFinite(retryAfter)).toBe(true);
    expect(retryAfter).toBeGreaterThan(0);
    await expect(response.json()).resolves.toEqual({
      error: { code: "RATE_LIMITED", message: "Too many attempts." },
    });
  });

  it("keeps a separate budget per client IP", async () => {
    const limiter = createMemoryRateLimiter({ limit: 1, windowMs: 60_000 });
    const { baseUrl } = await start(limiter);

    const first = await fetch(baseUrl, { headers: { "cf-connecting-ip": "203.0.113.1" } });
    const second = await fetch(baseUrl, { headers: { "cf-connecting-ip": "203.0.113.1" } });
    const other = await fetch(baseUrl, { headers: { "cf-connecting-ip": "198.51.100.7" } });

    expect([first.status, second.status, other.status]).toEqual([200, 429, 200]);
  });

  it("fails open when the limiter throws", async () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    const { baseUrl } = await start({
      check: async () => {
        throw new Error("limiter unavailable");
      },
    });

    const response = await fetch(baseUrl);

    expect(response.status).toBe(200);
    expect(errorSpy).toHaveBeenCalledOnce();
  });
});
