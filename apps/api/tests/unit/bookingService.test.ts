import { describe, expect, it } from "vitest";
import { createBookingService } from "../../src/bookings/service.js";
import type { Actor } from "../../src/bookings/types.js";
import { fixedClock } from "../../src/lib/clock.js";
import { DomainError } from "../../src/lib/errors.js";
import { StubBookingRepository } from "../support/stubBookings.js";

const NOW = fixedClock("2026-12-12T09:00:00.000Z");
const USER: Actor = { id: "user-1", role: "USER" };
const EVENT_ID = "8f14e45f-ceea-467f-a1b2-3a1f0f0c9d21";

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

    const booking = await service.book(USER, EVENT_ID, { tickets: 2 });

    expect(booking).toMatchObject({ tickets: 2, status: "confirmed", totalPaise: 299800 });
    expect(bookings.bookCalls).toHaveLength(1);
    expect(bookings.bookCalls[0]).toEqual({
      eventId: EVENT_ID,
      userId: "user-1",
      tickets: 2,
      now: NOW.now(),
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
