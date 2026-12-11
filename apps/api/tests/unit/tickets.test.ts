import { describe, expect, it } from "vitest";
import { MAX_TICKETS_PER_BOOKING, assertValidTicketCount } from "../../src/lib/tickets.js";

describe("assertValidTicketCount", () => {
  it.each([1, 2, 3, 10])("accepts a whole number of tickets (%i)", (tickets) => {
    expect(assertValidTicketCount(tickets, 100)).toBe(tickets);
  });

  it("accepts the whole remaining inventory when it is within the cap", () => {
    expect(assertValidTicketCount(7, 7)).toBe(7);
  });

  it("refuses to drain an event above the cap, even when inventory allows it", () => {
    // 37 seats left does not make 37 tickets a legal request: the per-booking
    // cap is a policy limit, so it is reported ahead of availability.
    expect(() => assertValidTicketCount(37, 37)).toThrowError(
      expect.objectContaining({ code: "TICKET_LIMIT" }),
    );
  });

  it("accepts the per-booking cap exactly", () => {
    expect(assertValidTicketCount(MAX_TICKETS_PER_BOOKING, 500)).toBe(MAX_TICKETS_PER_BOOKING);
  });

  it.each([0, -1, -12, 2.5, Number.NaN, Number.POSITIVE_INFINITY])(
    "rejects a non-positive or non-integer count (%s)",
    (tickets) => {
      expect(() => assertValidTicketCount(tickets, 100)).toThrowError(
        expect.objectContaining({ code: "TICKET_INVALID_COUNT", status: 400 }),
      );
    },
  );

  it.each(["2", null, undefined, {}, [], true])(
    "rejects a non-numeric payload (%s)",
    (tickets) => {
      expect(() => assertValidTicketCount(tickets, 100)).toThrowError(
        expect.objectContaining({ code: "TICKET_INVALID_COUNT" }),
      );
    },
  );

  it("rejects more tickets than seats available", () => {
    expect(() => assertValidTicketCount(5, 3)).toThrowError(
      expect.objectContaining({ code: "SEATS_INSUFFICIENT", status: 409 }),
    );
  });

  it("rejects any booking against a sold-out event", () => {
    expect(() => assertValidTicketCount(1, 0)).toThrowError(
      expect.objectContaining({ code: "SEATS_INSUFFICIENT" }),
    );
  });

  it("prefers the per-booking cap over availability when both are violated", () => {
    // 11 tickets against 5 seats is a policy breach first: the cap is what the
    // caller can fix, availability is what the world will not change.
    expect(() => assertValidTicketCount(11, 5)).toThrowError(
      expect.objectContaining({ code: "TICKET_LIMIT", status: 400 }),
    );
  });

  it("rejects a negative inventory instead of trusting it", () => {
    expect(() => assertValidTicketCount(1, -3)).toThrowError(
      expect.objectContaining({ code: "SEATS_INSUFFICIENT" }),
    );
  });
});
