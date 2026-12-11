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

describe("unexpected error responses", () => {
  let server: Server;
  let baseUrl: string;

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
});
