import { EventEmitter } from "node:events";
import { describe, expect, it, vi } from "vitest";
import type { Request, Response } from "express";
import { createRequestLogger } from "../../src/lib/requestLog.js";

/**
 * These specs read the log line as JSON and assert the *shape*, because the
 * shape is the safety property: nothing is spread from the request, so a body
 * or a header cannot arrive in the log by accident.
 */

type Captured = { line: string; level: "info" | "error"; json: Record<string, unknown> };

function capture(): { write: (line: string, level: "info" | "error") => void; lines: Captured[] } {
  const lines: Captured[] = [];
  return {
    lines,
    write: (line, level) => {
      lines.push({ line, level, json: JSON.parse(line) as Record<string, unknown> });
    },
  };
}

function exchange(options: {
  method?: string;
  url?: string;
  status?: number;
  headers?: Record<string, string>;
  route?: { path: string };
  baseUrl?: string;
  locals?: Record<string, unknown>;
  user?: { id: string; role: string; email: string };
}): { req: Request; res: Response; finish: () => void } {
  const emitter = new EventEmitter() as unknown as Response;
  (emitter as unknown as { statusCode: number }).statusCode = options.status ?? 200;
  (emitter as unknown as { locals: Record<string, unknown> }).locals = options.locals ?? {};

  const req = {
    method: options.method ?? "GET",
    baseUrl: options.baseUrl ?? "/api/events",
    route: options.route ?? { path: "/" },
    user: options.user,
    get: (name: string) => options.headers?.[name.toLowerCase()],
  } as unknown as Request;

  return { req, res: emitter, finish: () => emitter.emit("finish") };
}

describe("request log — one line per request, in one shape", () => {
  it("writes a line with the actor id and role but never the email", () => {
    const sink = capture();
    const log = createRequestLogger({ ...sink });

    const { req, res, finish } = exchange({
      method: "POST",
      baseUrl: "/api/events",
      route: { path: "/:id/book" },
      status: 201,
      headers: { "cf-ray": "8f2c1d4e5b6a7c8d-SIN" },
      user: { id: "user-1", role: "USER", email: "customer@example.com" },
    });
    log(req, res, () => {});
    finish();

    expect(sink.lines).toHaveLength(1);
    const { level, json } = sink.lines[0]!;
    expect(level).toBe("info");
    expect(json).toMatchObject({
      ray: "8f2c1d4e5b6a7c8d-SIN",
      method: "POST",
      route: "/api/events/:id/book",
      status: 201,
      actor: "user-1",
      role: "USER",
    });
    expect(typeof json.ms).toBe("number");
    expect(sink.lines[0]!.line).not.toContain("customer@example.com");
  });

  it("logs a refusal with its domain code, at info", () => {
    const sink = capture();
    const log = createRequestLogger({ ...sink });

    const { req, res, finish } = exchange({
      method: "POST",
      route: { path: "/:id/book" },
      status: 409,
      locals: { errorCode: "EVENT_NOT_BOOKABLE" },
    });
    log(req, res, () => {});
    finish();

    expect(sink.lines[0]!.json).toMatchObject({ status: 409, code: "EVENT_NOT_BOOKABLE" });
    expect(sink.lines[0]!.level).toBe("info");
  });

  it("raises a 5xx to error level", () => {
    const sink = capture();
    const log = createRequestLogger({ ...sink });

    const { req, res, finish } = exchange({ status: 500, locals: { errorCode: "INTERNAL_ERROR" } });
    log(req, res, () => {});
    finish();

    expect(sink.lines[0]!.level).toBe("error");
    expect(sink.lines[0]!.json.status).toBe(500);
  });

  it("names the requests that matched no route, instead of a path", () => {
    const sink = capture();
    const log = createRequestLogger({ ...sink });

    const req = {
      method: "GET",
      baseUrl: "",
      route: undefined,
      get: () => undefined,
    } as unknown as Request;
    const emitter = new EventEmitter() as unknown as Response;
    (emitter as unknown as { statusCode: number }).statusCode = 404;
    (emitter as unknown as { locals: Record<string, unknown> }).locals = {};

    log(req, emitter, () => {});
    emitter.emit("finish");

    expect(sink.lines[0]!.json.route).toBe("unmatched");
  });

  it("samples uneventful reads, and never samples a slow one", () => {
    const sink = capture();
    let clock = 1_000;
    const log = createRequestLogger({
      ...sink,
      sampleRate: 0,
      slowMs: 500,
      random: () => 0.99,
      now: () => clock,
    });

    const quick = exchange({ status: 200 });
    log(quick.req, quick.res, () => {});
    quick.finish();
    expect(sink.lines).toHaveLength(0);

    // Start the clock at 1_000, then let 750 ms pass before the response ends:
    // the middleware captured `started` when it was called.
    const slow = exchange({ status: 200 });
    log(slow.req, slow.res, () => {});
    clock += 750;
    slow.finish();
    expect(sink.lines).toHaveLength(1);
    expect(sink.lines[0]!.json.ms).toBeGreaterThanOrEqual(750);
  });

  it("never samples a write or a refusal", () => {
    const sink = capture();
    const log = createRequestLogger({ ...sink, sampleRate: 0, random: () => 0.99 });

    for (const exchangeOptions of [
      { method: "POST", status: 201 },
      { method: "GET", status: 401 },
      { method: "DELETE", status: 204 },
    ]) {
      const { req, res, finish } = exchange(exchangeOptions);
      log(req, res, () => {});
      finish();
    }

    expect(sink.lines).toHaveLength(3);
  });

  it("cannot log a body or an authorization header, because it never reads them", () => {
    const sink = capture();
    const log = createRequestLogger({ ...sink });

    const req = {
      method: "POST",
      baseUrl: "/api/auth",
      route: { path: "/login" },
      body: { email: "someone@example.com", password: "Gatepass#2027" },
      headers: { authorization: "Bearer eyJhbGciOiJIUzI1NiJ9.secret" },
      get: (name: string) =>
        name.toLowerCase() === "authorization" ? "Bearer eyJhbGciOiJIUzI1NiJ9.secret" : undefined,
    } as unknown as Request;
    const emitter = new EventEmitter() as unknown as Response;
    (emitter as unknown as { statusCode: number }).statusCode = 200;
    (emitter as unknown as { locals: Record<string, unknown> }).locals = {};

    log(req, emitter, () => {});
    emitter.emit("finish");

    const line = sink.lines[0]!.line;
    expect(line).not.toContain("someone@example.com");
    expect(line).not.toContain("Gatepass#2027");
    expect(line).not.toContain("secret");
  });

  it("swallows its own failures rather than breaking a response", () => {
    const log = createRequestLogger({
      write: () => {
        throw new Error("sink is down");
      },
    });
    const { req, res, finish } = exchange({ status: 200 });

    log(req, res, () => {});
    expect(() => finish()).not.toThrow();
  });

  it("is mounted by the app and carries the real response through", async () => {
    const { createApp } = await import("../../src/app.js");
    const { FakeUserRepository } = await import("../support/fakeUsers.js");
    const app = createApp({
      databaseUrl: "",
      jwtSecret: "unit-test-secret-that-is-long-enough",
      users: new FakeUserRepository(),
    });

    const server = app.listen(0);
    await new Promise((resolve) => server.once("listening", resolve));
    const address = server.address();
    if (address === null || typeof address === "string") throw new Error("no port");
    const stdout = vi.spyOn(console, "log").mockImplementation(() => {});
    const stderr = vi.spyOn(console, "error").mockImplementation(() => {});

    try {
      const response = await fetch(`http://127.0.0.1:${address.port}/api/auth/login`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ email: "nobody@example.com", password: "Gatepass#2027" }),
      });
      expect(response.status).toBe(401);

      const lines = [...stdout.mock.calls, ...stderr.mock.calls]
        .map((call) => String(call[0]))
        .filter((line) => line.startsWith("{"));

      expect(lines).toHaveLength(1);
      const json = JSON.parse(lines[0]!) as Record<string, unknown>;
      expect(json).toMatchObject({ method: "POST", route: "/api/auth/login", status: 401 });
      expect(lines[0]).not.toContain("nobody@example.com");
      expect(lines[0]).not.toContain("Gatepass#2027");
    } finally {
      stdout.mockRestore();
      stderr.mockRestore();
      await new Promise((resolve) => server.close(resolve));
    }
  });
});
