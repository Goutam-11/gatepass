import { createServer, type Server } from "node:http";
import { once } from "node:events";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createApp } from "../../src/app.js";
import type { UserRepository } from "../../src/auth/types.js";

/**
 * Unexpected errors reach the client through one handler. A driver error can
 * carry the connection string, so the response must never echo `error.message`.
 */
const DRIVER_FAILURE = new Error(
  "connect ECONNREFUSED postgresql://neondb_owner:npg_secret@db.example/x",
);

const failingUsers: UserRepository = {
  create: () => Promise.reject(DRIVER_FAILURE),
  findByEmail: () => Promise.reject(DRIVER_FAILURE),
  findById: () => Promise.reject(DRIVER_FAILURE),
  updateRole: () => Promise.reject(DRIVER_FAILURE),
};

let server: Server;
let baseUrl: string;

describe("unexpected error responses", () => {
  beforeAll(async () => {
    const app = createApp({
      databaseUrl: "",
      jwtSecret: "unit-test-secret-that-is-long-enough",
      users: failingUsers,
    });

    server = createServer(app);
    server.listen(0, "127.0.0.1");
    await once(server, "listening");
    const address = server.address();
    if (address === null || typeof address === "string") {
      throw new Error("expected a port-bound server");
    }
    baseUrl = `http://127.0.0.1:${address.port}`;
  });

  afterAll(async () => {
    server.close();
    await once(server, "close");
  });

  it("returns a generic 500 without leaking driver detail", async () => {
    const response = await fetch(`${baseUrl}/api/auth/login`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ email: "someone@example.com", password: "correct-horse" }),
    });
    const body = (await response.json()) as Record<string, unknown>;
    const serialized = JSON.stringify(body);

    expect(response.status).toBe(500);
    expect(serialized).not.toContain("npg_secret");
    expect(serialized).not.toContain("ECONNREFUSED");
    expect(serialized).not.toContain("postgresql://");
    expect(body).toMatchObject({ error: { code: "INTERNAL_ERROR" } });
  });

/**
 * Body-parser failures are client mistakes with an HTTP status already attached;
 * they must not fall into the "unexpected error" branch, which exists to hide
 * driver detail. The raw fragment must not be echoed back either.
 */
describe("unreadable request bodies", () => {
  it("answers 400 VALIDATION for malformed JSON instead of 500", async () => {
    const response = await fetch(`${baseUrl}/api/auth/register`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: '{"email": "nobody@example.com", "password":',
    });
    const body = (await response.json()) as Record<string, unknown>;
    const serialized = JSON.stringify(body);

    expect(response.status).toBe(400);
    expect(body).toMatchObject({ error: { code: "VALIDATION" } });
    expect(serialized).not.toContain("nobody@example.com");
  });

  it("answers 413 when the body is over the cap", async () => {
    const response = await fetch(`${baseUrl}/api/auth/register`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ email: "big@example.com", password: "x".repeat(300 * 1024) }),
    });
    const body = (await response.json()) as Record<string, unknown>;

    expect(response.status).toBe(413);
    expect(body).toMatchObject({ error: { code: "VALIDATION" } });
  });
});
});

/**
 * A 4xx status is not proof that the caller was at fault: a driver or an
 * upstream HTTP client can attach one. Only body-parser's own failures belong
 * in the VALIDATION branch; anything else must stay a logged 500.
 */
describe("internal failures that carry a 4xx status", () => {
  const UPSTREAM_400 = Object.assign(
    new Error("upstream request failed: 400 postgresql://neondb_owner:npg_secret@db.example/x"),
    { status: 400 },
  );

  const users: UserRepository = {
    create: () => Promise.reject(UPSTREAM_400),
    findByEmail: () => Promise.reject(UPSTREAM_400),
    findById: () => Promise.reject(UPSTREAM_400),
    updateRole: () => Promise.reject(UPSTREAM_400),
  };

  let innerServer: Server;
  let innerBaseUrl: string;

  beforeAll(async () => {
    innerServer = createServer(
      createApp({ databaseUrl: "", jwtSecret: "unit-test-secret-that-is-long-enough", users }),
    ).listen(0, "127.0.0.1");
    await once(innerServer, "listening");

    const address = innerServer.address();
    if (address === null || typeof address === "string") {
      throw new Error("expected a port-bound server");
    }
    innerBaseUrl = `http://127.0.0.1:${address.port}`;
  });

  afterAll(async () => {
    innerServer.close();
    await once(innerServer, "close");
  });

  it("answers 500 INTERNAL_ERROR instead of blaming the request body", async () => {
    const response = await fetch(`${innerBaseUrl}/api/auth/login`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ email: "someone@example.com", password: "correct-horse" }),
    });
    const body = (await response.json()) as Record<string, unknown>;
    const serialized = JSON.stringify(body);

    expect(response.status).toBe(500);
    expect(body).toMatchObject({ error: { code: "INTERNAL_ERROR" } });
    expect(serialized).not.toContain("npg_secret");
    expect(serialized).not.toContain("upstream request failed");
  });
});
