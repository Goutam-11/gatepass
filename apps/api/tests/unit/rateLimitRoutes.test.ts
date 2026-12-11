import { createServer, type Server } from "node:http";
import { once } from "node:events";
import { afterEach, describe, expect, it } from "vitest";
import { createApp } from "../../src/app.js";
import { createMemoryRateLimiter, type RateLimiter } from "../../src/lib/rateLimit.js";
import { FakeUserRepository } from "../support/fakeUsers.js";

const SECRET = "unit-test-secret-that-is-long-enough";
const PASSWORD = "s3cret-token";

type Limiters = { register: RateLimiter; login: RateLimiter };

const servers: Server[] = [];

function authLimiters(): Limiters {
  return {
    register: createMemoryRateLimiter({ limit: 5, windowMs: 60_000 }),
    login: createMemoryRateLimiter({ limit: 10, windowMs: 60_000 }),
  };
}

async function start(limiters: Limiters): Promise<string> {
  const app = createApp({
    databaseUrl: "",
    jwtSecret: SECRET,
    users: new FakeUserRepository(),
    limiters,
  });

  const server = createServer(app).listen(0, "127.0.0.1");
  servers.push(server);
  await once(server, "listening");

  const address = server.address();
  if (address === null || typeof address === "string") {
    throw new Error("expected a TCP address");
  }

  return `http://127.0.0.1:${address.port}`;
}

async function post(
  baseUrl: string,
  path: string,
  payload: unknown,
  clientIp: string,
): Promise<Response> {
  return fetch(`${baseUrl}${path}`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "cf-connecting-ip": clientIp,
    },
    body: JSON.stringify(payload),
  });
}

afterEach(async () => {
  await Promise.all(
    servers.splice(0).map((server) => {
      server.closeAllConnections();
      return new Promise<void>((resolve, reject) => {
        server.close((error) => (error === undefined ? resolve() : reject(error)));
      });
    }),
  );
});

describe("rate-limited auth routes", () => {
  it("allows five registrations from one IP and rejects the sixth", async () => {
    const baseUrl = await start(authLimiters());
    const statuses: number[] = [];
    let last: Response | undefined;

    for (let index = 0; index < 6; index += 1) {
      last = await post(
        baseUrl,
        "/api/auth/register",
        { email: `register-${index}@example.com`, password: PASSWORD },
        "203.0.113.1",
      );
      statuses.push(last.status);
    }

    expect(statuses).toEqual([201, 201, 201, 201, 201, 429]);

    if (last === undefined) {
      throw new Error("expected a final response");
    }
    await expect(last.json()).resolves.toMatchObject({ error: { code: "RATE_LIMITED" } });
    expect(Number(last.headers.get("retry-after"))).toBeGreaterThan(0);
  });

  it("keeps a separate registration budget for another IP", async () => {
    const baseUrl = await start(authLimiters());

    for (let index = 0; index < 5; index += 1) {
      const allowed = await post(
        baseUrl,
        "/api/auth/register",
        { email: `exhausted-${index}@example.com`, password: PASSWORD },
        "203.0.113.1",
      );
      expect(allowed.status).toBe(201);
    }

    const blocked = await post(
      baseUrl,
      "/api/auth/register",
      { email: "blocked@example.com", password: PASSWORD },
      "203.0.113.1",
    );
    const other = await post(
      baseUrl,
      "/api/auth/register",
      { email: "other@example.com", password: PASSWORD },
      "198.51.100.7",
    );

    expect([blocked.status, other.status]).toEqual([429, 201]);
  });

  it("allows ten login attempts from one IP and rejects the eleventh", async () => {
    const baseUrl = await start(authLimiters());
    const statuses: number[] = [];

    for (let index = 0; index < 11; index += 1) {
      const response = await post(
        baseUrl,
        "/api/auth/login",
        { email: "nobody@example.com", password: PASSWORD },
        "203.0.113.1",
      );
      statuses.push(response.status);
    }

    expect(statuses).toEqual([401, 401, 401, 401, 401, 401, 401, 401, 401, 401, 429]);
  });
});
