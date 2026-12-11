import type { NextFunction, Request, RequestHandler, Response } from "express";
import { describe, expect, it, vi } from "vitest";
import { authenticate, requireRole } from "../../src/auth/guard.js";
import { signAccessToken, type Role } from "../../src/lib/tokens.js";

const SECRET = "unit-test-secret-that-is-long-enough";

type Captured = { status: number | null; body: unknown };

type Outcome = { captured: Captured; next: ReturnType<typeof vi.fn> };

function fakeResponse(): { response: Response; captured: Captured } {
  const captured: Captured = { status: null, body: null };
  const response = {
    status(code: number) {
      captured.status = code;
      return response;
    },
    json(body: unknown) {
      captured.body = body;
      return response;
    },
  } as unknown as Response;

  return { response, captured };
}

function fakeRequest(authorization?: string): Request {
  return { headers: authorization === undefined ? {} : { authorization } } as unknown as Request;
}

async function run(middleware: RequestHandler, req: Request): Promise<Outcome> {
  const { response, captured } = fakeResponse();
  const next = vi.fn();

  await middleware(req, response, next as unknown as NextFunction);

  return { captured, next };
}

async function tokenFor(role: Role): Promise<string> {
  return signAccessToken({ id: "user-1", role, email: "asha@example.com" }, SECRET);
}

function requestAs(role: Role): Request {
  const req = fakeRequest();

  req.user = { id: "user-1", role, email: "asha@example.com" };

  return req;
}

describe("authenticate", () => {
  it("attaches the verified claims and continues", async () => {
    const req = fakeRequest(`Bearer ${await tokenFor("USER")}`);

    const { captured, next } = await run(authenticate(SECRET), req);

    expect(captured.status).toBeNull();
    expect(next).toHaveBeenCalledOnce();
    expect(req.user).toEqual({ id: "user-1", role: "USER", email: "asha@example.com" });
  });

  it.each([
    undefined,
    "",
    "Bearer",
    "Bearer ",
    "Basic dXNlcjpwYXNz",
    "Bearer not-a-token",
  ])("rejects the authorization header %j", async (authorization) => {
    const { captured, next } = await run(authenticate(SECRET), fakeRequest(authorization));

    expect(captured).toEqual({
      status: 401,
      body: { error: { code: "NOT_AUTHENTICATED", message: expect.any(String) } },
    });
    expect(next).not.toHaveBeenCalled();
  });

  it("rejects a token signed with another secret", async () => {
    const req = fakeRequest(`Bearer ${await tokenFor("USER")}`);

    const { captured, next } = await run(authenticate("another-secret-that-is-long-enough"), req);

    expect(captured.status).toBe(401);
    expect(next).not.toHaveBeenCalled();
  });
});

describe("requireRole", () => {
  it("lets an allowed role through", async () => {
    const { captured, next } = await run(requireRole("ORGANIZER", "ADMIN"), requestAs("ORGANIZER"));

    expect(captured.status).toBeNull();
    expect(next).toHaveBeenCalledOnce();
  });

  it("refuses a role that is not allowed", async () => {
    const { captured, next } = await run(requireRole("ORGANIZER"), requestAs("USER"));

    expect(captured).toEqual({
      status: 403,
      body: { error: { code: "FORBIDDEN", message: expect.any(String) } },
    });
    expect(next).not.toHaveBeenCalled();
  });

  it("refuses a request that was never authenticated", async () => {
    const { captured, next } = await run(requireRole("ORGANIZER"), fakeRequest());

    expect(captured.status).toBe(401);
    expect(captured.body).toMatchObject({ error: { code: "NOT_AUTHENTICATED" } });
    expect(next).not.toHaveBeenCalled();
  });
});
