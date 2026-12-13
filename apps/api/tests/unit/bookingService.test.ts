import { describe, expect, it } from "vitest";
import { createBookingService } from "../../src/bookings/service.js";
import type { Actor } from "../../src/bookings/types.js";
import { fixedClock } from "../../src/lib/clock.js";
import { DomainError } from "../../src/lib/errors.js";
import { SAMPLE_BOOKING, StubBookingRepository } from "../support/stubBookings.js";

const NOW = fixedClock("2026-12-12T09:00:00.000Z");
const USER: Actor = { id: "user-1", role: "USER" };
const OTHER_USER: Actor = { id: "user-2", role: "USER" };
const EVENT_ID = "8f14e45f-ceea-467f-a1b2-3a1f0f0c9d21";
const KEY = "idem-key-0001abcd";

function setup() {
  const bookings = new StubBookingRepository();
  return { bookings, service: createBookingService({ bookings, clock: NOW }) };
}

async function rejection(promise: Promise<unknown>): Promise<DomainError> {
  try {
    await promise;
  } catch (error) {
    if (error instanceof DomainError) {
      return error;
    }
    throw error;
  }

  throw new Error("expected a DomainError");
}

describe("book", () => {
  it("books the requested tickets for the caller and returns the booking", async () => {
    const { bookings, service } = setup();

    const { booking, replay } = await service.book(USER, EVENT_ID, { tickets: 2 });

    expect(booking).toMatchObject({ tickets: 2, status: "confirmed", totalPaise: 299800 });
    expect(replay).toBe(false);
    expect(bookings.bookCalls).toHaveLength(1);
    expect(bookings.bookCalls[0]).toEqual({
      eventId: EVENT_ID,
      userId: "user-1",
      tickets: 2,
      now: NOW.now(),
      idempotencyKey: null,
    });
  });

  it("answers 409 EVENT_NOT_BOOKABLE when the statement matched nothing", async () => {
    const { bookings, service } = setup();
    bookings.bookResult = null;

    const error = await rejection(service.book(USER, EVENT_ID, { tickets: 2 }));

    expect(error).toMatchObject({ code: "EVENT_NOT_BOOKABLE", status: 409 });
  });

  it("answers the same 409 for an id that cannot be an event, without reading anything", async () => {
    const { bookings, service } = setup();

    const error = await rejection(service.book(USER, "not-a-uuid", { tickets: 2 }));

    expect(error).toMatchObject({ code: "EVENT_NOT_BOOKABLE", status: 409 });
    expect(bookings.bookCalls).toHaveLength(0);
  });

  it("validates the count before it touches the repository", async () => {
    const { bookings, service } = setup();

    const error = await rejection(service.book(USER, EVENT_ID, { tickets: 11 }));

    expect(error.code).toBe("TICKET_LIMIT");
    expect(bookings.bookCalls).toHaveLength(0);
  });

  it("does not disguise an unexpected repository failure", async () => {
    const { bookings, service } = setup();
    bookings.book = () => Promise.reject(new Error("connection reset"));

    await expect(service.book(USER, EVENT_ID, { tickets: 2 })).rejects.toThrow("connection reset");
  });
});

describe("book with an Idempotency-Key", () => {
  it("passes the key to the statement and reports a first attempt", async () => {
    const { bookings, service } = setup();

    const outcome = await service.book(USER, EVENT_ID, { tickets: 2 }, KEY);

    expect(outcome.replay).toBe(false);
    expect(bookings.bookCalls[0]).toMatchObject({ idempotencyKey: KEY });
  });

  it("returns the row the key already made, without running the statement again", async () => {
    const { bookings, service } = setup();
    bookings.replayResult = { ...SAMPLE_BOOKING, id: "booking-original" };

    const replay = await service.replay(USER, KEY);

    expect(replay).toMatchObject({ id: "booking-original" });
    expect(bookings.replayCalls).toEqual([{ userId: "user-1", key: KEY }]);
  });

  it("scopes the lookup to the caller, never globally", async () => {
    const { bookings, service } = setup();

    await service.replay(OTHER_USER, KEY);

    expect(bookings.replayCalls).toEqual([{ userId: "user-2", key: KEY }]);
  });

  it.each(["23505", "P2002"])(
    "turns the losing side of a unique violation (%s) into the winner's replay",
    async (code) => {
      const { bookings, service } = setup();
      bookings.bookError = Object.assign(new Error("duplicate key value"), { code });
      bookings.replayResult = { ...SAMPLE_BOOKING, id: "booking-winner" };

      const outcome = await service.book(USER, EVENT_ID, { tickets: 2 }, KEY);

      expect(outcome).toMatchObject({
        replay: true,
        booking: { id: "booking-winner" },
      });
      expect(bookings.bookCalls).toHaveLength(1);
      expect(bookings.replayCalls).toEqual([{ userId: "user-1", key: KEY }]);
    },
  );

  it("does not turn any other failure into a replay", async () => {
    const { bookings, service } = setup();
    bookings.bookError = Object.assign(new Error("connection reset"), { code: "57P01" });

    await expect(service.book(USER, EVENT_ID, { tickets: 2 }, KEY)).rejects.toThrow(
      "connection reset",
    );
    expect(bookings.replayCalls).toHaveLength(0);
  });

  it("does not swallow a unique violation when the caller sent no key", async () => {
    const { bookings, service } = setup();
    const violation = Object.assign(new Error("duplicate key value"), { code: "23505" });
    bookings.bookError = violation;

    await expect(service.book(USER, EVENT_ID, { tickets: 2 })).rejects.toBe(violation);
    expect(bookings.replayCalls).toHaveLength(0);
  });
});

describe("cancel", () => {
  const BOOKING_ID = "b3c9d0a1-77e2-4f18-9c33-2a5f8e1d4b66";

  it("cancels the caller's booking and returns it", async () => {
    const { bookings, service } = setup();
    bookings.cancelResult = {
      ...bookings.cancelResult!,
      status: "cancelled",
      cancelledAt: NOW.now(),
    };

    const booking = await service.cancel(USER, BOOKING_ID);

    expect(booking).toMatchObject({ status: "cancelled" });
    expect(bookings.cancelCalls).toEqual([
      { bookingId: BOOKING_ID, userId: "user-1", now: NOW.now() },
    ]);
  });

  it("answers 409 NOT_CANCELLABLE when the statement matched nothing", async () => {
    const { bookings, service } = setup();
    bookings.cancelResult = null;

    const error = await rejection(service.cancel(USER, BOOKING_ID));

    expect(error).toMatchObject({ code: "NOT_CANCELLABLE", status: 409 });
  });

  it("answers the same 409 for an id that cannot be a booking", async () => {
    const { bookings, service } = setup();

    const error = await rejection(service.cancel(USER, "not-a-uuid"));

    expect(error.code).toBe("NOT_CANCELLABLE");
    expect(bookings.cancelCalls).toHaveLength(0);
  });

  it("does not disguise an unexpected repository failure", async () => {
    const { bookings, service } = setup();
    bookings.cancel = () => Promise.reject(new Error("connection reset"));

    await expect(service.cancel(USER, BOOKING_ID)).rejects.toThrow("connection reset");
  });
});

describe("mine", () => {
  it("returns the caller's bookings in one page envelope", async () => {
    const { bookings, service } = setup();

    const result = await service.mine(USER, {});

    expect(result.meta).toEqual({ page: 1, pageSize: 12, total: 1 });
    expect(result.data).toHaveLength(1);
    expect(bookings.mineCalls).toEqual([{ userId: "user-1", skip: 0, take: 12 }]);
  });

  it("answers an empty first page when the caller has none", async () => {
    const { bookings, service } = setup();
    bookings.rows = [];

    await expect(service.mine(USER, { page: "9" })).resolves.toEqual({
      data: [],
      meta: { page: 1, pageSize: 12, total: 0 },
    });
  });

  it("asks for the total and the page at the same time", async () => {
    const { bookings, service } = setup();
    const order: string[] = [];
    const realCount = bookings.countByUser.bind(bookings);
    const realPage = bookings.pageByUser.bind(bookings);
    let countSettled = false;

    bookings.countByUser = async () => {
      const total = await realCount();
      countSettled = true;
      return total;
    };
    bookings.pageByUser = async (userId, window) => {
      order.push(countSettled ? "page-after-count" : "page-with-count");
      return realPage(userId, window);
    };

    await service.mine(USER, {});

    expect(order).toEqual(["page-with-count"]);
  });

  it("asks for a second page only when the requested one was past the end", async () => {
    const { bookings, service } = setup();
    bookings.rows = [{ ...bookings.rows[0]! }, { ...bookings.rows[0]!, id: "booking-2" }];

    await service.mine(USER, { pageSize: "1" });
    expect(bookings.mineCalls).toHaveLength(1);

    const clamped = await service.mine(USER, { page: "99", pageSize: "1" });

    expect(clamped.meta).toEqual({ page: 2, pageSize: 1, total: 2 });
    expect(bookings.mineCalls.slice(1).map((call) => call.skip)).toEqual([98, 1]);
  });

  it("does not ask twice when the caller has no bookings", async () => {
    const { bookings, service } = setup();
    bookings.rows = [];

    const result = await service.mine(USER, { page: "4" });

    expect(result.meta).toEqual({ page: 1, pageSize: 12, total: 0 });
    expect(bookings.mineCalls).toHaveLength(1);
  });

  it("clamps a page past the end to the last one", async () => {
    const { bookings, service } = setup();
    bookings.rows = [{ ...bookings.rows[0]! }, { ...bookings.rows[0]!, id: "booking-2" }];

    const result = await service.mine(USER, { page: "99", pageSize: "1" });

    expect(result.meta).toEqual({ page: 2, pageSize: 1, total: 2 });
    expect(bookings.mineCalls.at(-1)).toEqual({ userId: "user-1", skip: 1, take: 1 });
  });
});
