import { createServer, type Server } from "node:http";
import { once } from "node:events";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createApp } from "../../src/app.js";
import { verifyAccessToken } from "../../src/lib/tokens.js";
import { FakeUserRepository } from "../support/fakeUsers.js";

const SECRET = "unit-test-secret-that-is-long-enough";
const PASSWORD = "s3cret-token";

type HttpResult = { status: number; body: Record<string, unknown> };

let server: Server;
let baseUrl: string;
let users: FakeUserRepository;

function bodyOf(result: HttpResult): Record<string, unknown> {
  const body = result.body;
  if (typeof body !== "object" || body === null) {
    throw new Error("expected a JSON object body");
  }
  return body;
}

function textAt(source: unknown, ...path: string[]): string {
  let current: unknown = source;
  for (const key of path) {
    if (typeof current !== "object" || current === null) {
      throw new Error(`expected an object at ${key}`);
    }
    current = (current as Record<string, unknown>)[key];
  }
  if (typeof current !== "string") {
    throw new Error(`expected a string at ${path.join(".")}`);
  }
  return current;
}

async function post(path: string, payload: unknown, token?: string): Promise<HttpResult> {
  const headers: Record<string, string> = { "content-type": "application/json" };
  if (token !== undefined) {
    headers.authorization = `Bearer ${token}`;
  }

  const response = await fetch(`${baseUrl}${path}`, {
    method: "POST",
    headers,
    body: JSON.stringify(payload),
  });

  return { status: response.status, body: (await response.json()) as Record<string, unknown> };
}

type RawResult = { status: number; body: string; headers: Headers };

/** Same request as `post`, but keeps the literal body bytes and the headers. */
async function postRaw(path: string, payload: unknown): Promise<RawResult> {
  const response = await fetch(`${baseUrl}${path}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(payload),
  });

  return { status: response.status, body: await response.text(), headers: response.headers };
}

beforeAll(async () => {
  users = new FakeUserRepository();
  server = createServer(createApp({ databaseUrl: "", jwtSecret: SECRET, users })).listen(0);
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

describe("POST /api/auth/register", () => {
  it("creates the account and returns a USER token", async () => {
    const result = await post("/api/auth/register", {
      email: "  Asha@Example.COM ",
      password: PASSWORD,
    });

    expect(result.status).toBe(201);
    expect(result.body.user).toMatchObject({ email: "asha@example.com", role: "USER" });
    await expect(verifyAccessToken(textAt(result.body, "token"), SECRET)).resolves.toMatchObject({
      role: "USER",
      email: "asha@example.com",
    });
  });

  it("maps a validation failure to its 400 envelope, fields included", async () => {
    const result = await post("/api/auth/register", {
      email: "weak@example.com",
      password: "short",
    });

    expect(result.status).toBe(400);
    expect(result.body.error).toMatchObject({
      code: "VALIDATION",
      fields: { password: expect.stringContaining("8") },
    });
  });

  it("answers 400 VALIDATION with a field error for a malformed email", async () => {
    const result = await post("/api/auth/register", {
      email: "not-an-email",
      password: PASSWORD,
    });

    // No new error code: a malformed address is the same field-error envelope
    // a weak password gets, keyed on `email`. The deployed API answered 201
    // and created the account.
    expect(result.status).toBe(400);
    expect(result.body.error).toMatchObject({
      code: "VALIDATION",
      message: expect.any(String),
      fields: { email: expect.any(String) },
    });
    expect(users.rows.map((row) => row.email)).not.toContain("not-an-email");
  });

  it("maps a duplicate email to 409 EMAIL_TAKEN", async () => {
    await post("/api/auth/register", { email: "taken@example.com", password: PASSWORD });

    const result = await post("/api/auth/register", {
      email: "TAKEN@example.com",
      password: PASSWORD,
    });

    expect(result.status).toBe(409);
    expect(result.body.error).toMatchObject({ code: "EMAIL_TAKEN" });
  });
});

describe("POST /api/auth/login", () => {
  it("returns a token for the right password", async () => {
    await post("/api/auth/register", { email: "login@example.com", password: PASSWORD });

    const result = await post("/api/auth/login", {
      email: "login@example.com",
      password: PASSWORD,
    });

    expect(result.status).toBe(200);
    await expect(verifyAccessToken(textAt(result.body, "token"), SECRET)).resolves.toMatchObject({
      email: "login@example.com",
    });
  });

  it("answers a wrong password with 401 INVALID_CREDENTIALS", async () => {
    await post("/api/auth/register", { email: "wrong@example.com", password: PASSWORD });

    const result = await post("/api/auth/login", {
      email: "wrong@example.com",
      password: "not-the-password",
    });

    expect(result.status).toBe(401);
    expect(result.body.error).toMatchObject({ code: "INVALID_CREDENTIALS" });
  });

  it("answers an unknown email with the same bytes as a wrong password", async () => {
    await post("/api/auth/register", { email: "identical@example.com", password: PASSWORD });

    const wrongPassword = await postRaw("/api/auth/login", {
      email: "identical@example.com",
      password: "not-the-password",
    });
    const unknownEmail = await postRaw("/api/auth/login", {
      email: "nobody@example.com",
      password: "not-the-password",
    });

    // The timing fix must not change a byte of the reply. Status, literal JSON
    // body, content type and length all stay identical; a branch on "was this
    // the dummy" when building the response would fail here.
    expect(unknownEmail.status).toBe(wrongPassword.status);
    expect(unknownEmail.status).toBe(401);
    expect(unknownEmail.body).toBe(wrongPassword.body);
    expect(unknownEmail.headers.get("content-type")).toBe(
      wrongPassword.headers.get("content-type"),
    );
    expect(unknownEmail.headers.get("content-length")).toBe(
      wrongPassword.headers.get("content-length"),
    );
  });

  it("still answers 401 INVALID_CREDENTIALS for a malformed email", async () => {
    // The control for the register fix: the login route must not grow the new
    // 400. A distinguishable validation answer would say which strings are
    // accounts, and one failure shape for every rejected sign-in is the point.
    const result = await post("/api/auth/login", {
      email: "login-not-an-email",
      password: PASSWORD,
    });

    expect(result.status).toBe(401);
    expect(result.body.error).toMatchObject({ code: "INVALID_CREDENTIALS" });
  });
});

describe("POST /api/auth/become-organizer", () => {
  it("refuses a request with no token", async () => {
    const result = await post("/api/auth/become-organizer", {});

    expect(result.status).toBe(401);
    expect(result.body.error).toMatchObject({ code: "NOT_AUTHENTICATED" });
  });

  it("promotes the caller and hands back a token with the new role", async () => {
    const registered = await post("/api/auth/register", {
      email: "organizer@example.com",
      password: PASSWORD,
    });
    const userToken = textAt(registered.body, "token");

    const result = await post("/api/auth/become-organizer", {}, userToken);

    expect(result.status).toBe(200);
    expect(result.body.user).toMatchObject({ role: "ORGANIZER" });
    await expect(verifyAccessToken(textAt(result.body, "token"), SECRET)).resolves.toMatchObject({
      role: "ORGANIZER",
    });
    await expect(verifyAccessToken(userToken, SECRET)).resolves.toMatchObject({ role: "USER" });
    expect(users.rows.find((row) => row.email === "organizer@example.com")?.role).toBe("ORGANIZER");
  });
});
