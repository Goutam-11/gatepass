import { describe, expect, it } from "vitest";
import {
  assertBookRequest,
  parseBookingQuery,
  parseIdempotencyKey,
} from "../../src/bookings/validation.js";
import { DomainError } from "../../src/lib/errors.js";

function domainErrorOf(run: () => unknown): DomainError {
  try {
    run();
  } catch (error) {
    if (error instanceof DomainError) {
      return error;
    }
    throw error;
  }

  throw new Error("expected a DomainError");
}

describe("assertBookRequest", () => {
  it("reads a whole ticket count", () => {
    expect(assertBookRequest({ tickets: 1 })).toBe(1);
    expect(assertBookRequest({ tickets: 2 })).toBe(2);
    expect(assertBookRequest({ tickets: 10 })).toBe(10);
  });

  it.each([
    ["zero", { tickets: 0 }],
    ["a negative count", { tickets: -1 }],
    ["a fraction", { tickets: 1.5 }],
    ["text", { tickets: "2" }],
    ["a missing count", {}],
    ["null", null],
    ["a string body", "tickets=2"],
    ["an array", [2]],
  ])("rejects %s as TICKET_INVALID_COUNT", (_label, body) => {
    const error = domainErrorOf(() => assertBookRequest(body));

    expect(error.code).toBe("TICKET_INVALID_COUNT");
    expect(error.status).toBe(400);
    expect(error.fields).toHaveProperty("tickets");
  });

  it("rejects more than ten tickets per request as TICKET_LIMIT", () => {
    const error = domainErrorOf(() => assertBookRequest({ tickets: 11 }));

    expect(error).toMatchObject({
      code: "TICKET_LIMIT",
      status: 400,
      fields: { tickets: "must be <= 10" },
    });
  });
});

describe("parseIdempotencyKey", () => {
  it("reads an absent header as no key", () => {
    expect(parseIdempotencyKey(undefined)).toBeNull();
  });

  it("accepts a string of 8 to 255 characters unchanged", () => {
    expect(parseIdempotencyKey("abcd1234")).toBe("abcd1234");
    expect(parseIdempotencyKey("k".repeat(255))).toBe("k".repeat(255));
  });

  it.each([
    ["an empty string", ""],
    ["seven characters", "abcdefg"],
    ["256 characters", "k".repeat(256)],
  ])("rejects %s as VALIDATION with the field error", (_label, value) => {
    const error = domainErrorOf(() => parseIdempotencyKey(value));

    expect(error).toMatchObject({
      code: "VALIDATION",
      status: 400,
      fields: { idempotencyKey: "must be 8–255 characters" },
    });
  });
});

describe("parseBookingQuery", () => {
  it("defaults to the first page of twelve", () => {
    expect(parseBookingQuery({})).toEqual({ page: 1, pageSize: 12 });
    expect(parseBookingQuery(undefined)).toEqual({ page: 1, pageSize: 12 });
  });

  it("reads the requested page and page size", () => {
    expect(parseBookingQuery({ page: "3", pageSize: "24" })).toEqual({ page: 3, pageSize: 24 });
  });

  it("clamps the page size to 48 and never asks for a page below one", () => {
    expect(parseBookingQuery({ pageSize: "100" }).pageSize).toBe(48);
    expect(parseBookingQuery({ pageSize: "0" }).pageSize).toBe(12);
    expect(parseBookingQuery({ pageSize: "many" }).pageSize).toBe(12);
    expect(parseBookingQuery({ page: "0" }).page).toBe(1);
    expect(parseBookingQuery({ page: "-2" }).page).toBe(1);
  });
});
