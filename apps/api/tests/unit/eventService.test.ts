import { describe, expect, it } from "vitest";
import { createEventService } from "../../src/events/service.js";
import type { Actor } from "../../src/events/types.js";
import { fixedClock } from "../../src/lib/clock.js";
import { DomainError } from "../../src/lib/errors.js";
import { FakeEventRepository } from "../support/fakeEvents.js";

const NOW = fixedClock("2026-12-11T12:00:00.000Z");
const ORGANIZER: Actor = { id: "organizer-a", role: "ORGANIZER" };
const ADMIN: Actor = { id: "admin-1", role: "ADMIN" };

function setup() {
  const events = new FakeEventRepository();
  return { events, service: createEventService({ events, clock: NOW }) };
}

/** A body as it would arrive over HTTP: untrusted, strings and all. */
const CREATE_BODY = {
  code: " gp-neon-nights ",
  name: "Neon Nights: Synthwave Live",
  venue: "Jawahar Kala Kendra, Jaipur",
  category: "concert",
  startsAt: "2027-02-14T13:30:00.000Z",
  pricePaise: 149900,
  seatsTotal: 240,
};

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

describe("createEvent", () => {
  it("publishes the event for the caller with every seat available", async () => {
    const { events, service } = setup();

    const created = await service.create(ORGANIZER, CREATE_BODY);

    expect(created).toMatchObject({
      code: "GP-NEON-NIGHTS",
      organizerId: "organizer-a",
      seatsTotal: 240,
      seatsAvailable: 240,
      currency: "INR",
      imageUrl: null,
    });
    expect(events.rows).toHaveLength(1);
    expect(created.startsAt.toISOString()).toBe("2027-02-14T13:30:00.000Z");
  });

  it("trusts the caller's id over anything in the body", async () => {
    const { service } = setup();

    const created = await service.create(ORGANIZER, {
      ...CREATE_BODY,
      organizerId: "someone-else",
    });

    expect(created.organizerId).toBe("organizer-a");
  });

  it("lets an ADMIN publish and owns the event by id", async () => {
    const { service } = setup();

    await expect(service.create(ADMIN, CREATE_BODY)).resolves.toMatchObject({
      organizerId: "admin-1",
    });
  });

  it("validates before it touches the repository", async () => {
    const { events, service } = setup();

    const error = await rejection(service.create(ORGANIZER, { ...CREATE_BODY, seatsTotal: 0 }));

    expect(error).toMatchObject({ code: "VALIDATION", status: 400 });
    expect(events.createCalls).toBe(0);
  });

  it("maps a lost race for the code to 409 EVENT_CODE_TAKEN", async () => {
    const { events, service } = setup();
    events.seed({ code: "GP-NEON-NIGHTS" });

    const error = await rejection(service.create(ORGANIZER, CREATE_BODY));

    expect(error).toMatchObject({
      code: "EVENT_CODE_TAKEN",
      status: 409,
      fields: { code: "is already taken" },
    });
  });

  it("does not disguise an unexpected repository failure as a domain error", async () => {
    const { events, service } = setup();
    events.create = () => Promise.reject(new Error("connection reset"));

    await expect(service.create(ORGANIZER, CREATE_BODY)).rejects.toThrow("connection reset");
  });
});
