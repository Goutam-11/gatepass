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

const ORGANIZER_B: Actor = { id: "organizer-b", role: "ORGANIZER" };

function seeded() {
  const context = setup();
  const event = context.events.seed({ code: "GP-NEON-NIGHTS" });
  return { ...context, event };
}

describe("updateEvent", () => {
  it("applies only the fields the owner sent", async () => {
    const { events, service, event } = seeded();

    const updated = await service.update(ORGANIZER, event.id, { name: "Neon Nights (Encore)" });

    expect(updated).toMatchObject({ name: "Neon Nights (Encore)", venue: event.venue });
    expect(events.updateCalls).toBe(1);
  });

  it("normalises a code the owner changes", async () => {
    const { service, event } = seeded();

    await expect(service.update(ORGANIZER, event.id, { code: " gp-2027 " })).resolves.toMatchObject(
      { code: "GP-2027" },
    );
  });

  it("maps a duplicate code to 409 on update", async () => {
    const { events, service, event } = seeded();
    events.seed({ code: "GP-TAKEN" });

    const error = await rejection(service.update(ORGANIZER, event.id, { code: "gp-taken" }));

    expect(error).toMatchObject({ code: "EVENT_CODE_TAKEN", status: 409 });
    expect(event.code).toBe("GP-NEON-NIGHTS");
  });

  it("validates after the ownership check but before writing", async () => {
    const { events, service, event } = seeded();

    const error = await rejection(service.update(ORGANIZER, event.id, { pricePaise: -1 }));

    expect(error.code).toBe("VALIDATION");
    expect(events.updateCalls).toBe(0);
  });
});

describe("deleteEvent", () => {
  it("removes the owner's event", async () => {
    const { events, service, event } = seeded();

    await service.remove(ORGANIZER, event.id);

    expect(events.rows).toHaveLength(0);
  });

  it("answers 404 for an event that does not exist", async () => {
    const { service } = setup();

    await expect(rejection(service.remove(ORGANIZER, "event-404"))).resolves.toMatchObject({
      code: "NOT_FOUND",
      status: 404,
    });
  });
});

describe("event ownership (IDOR)", () => {
  it("refuses organizer B on organizer A's event with 403 and writes nothing", async () => {
    const { events, service, event } = seeded();

    const update = await rejection(service.update(ORGANIZER_B, event.id, { name: "Hijacked" }));
    const remove = await rejection(service.remove(ORGANIZER_B, event.id));

    expect(update).toMatchObject({ code: "FORBIDDEN", status: 403 });
    expect(remove).toMatchObject({ code: "FORBIDDEN", status: 403 });
    expect(event.name).toBe("Event GP-NEON-NIGHTS");
    expect(events.rows).toHaveLength(1);
    expect(events.updateCalls).toBe(0);
  });

  it("checks ownership before it validates the body, so a stranger learns nothing", async () => {
    const { service, event } = seeded();

    const error = await rejection(service.update(ORGANIZER_B, event.id, { seatsTotal: 5 }));

    expect(error.code).toBe("FORBIDDEN");
  });

  it("lets a platform ADMIN mutate an event they do not own", async () => {
    const { service, event } = seeded();

    await expect(service.update(ADMIN, event.id, { name: "Curated" })).resolves.toMatchObject({
      name: "Curated",
      organizerId: "organizer-a",
    });
    await expect(service.remove(ADMIN, event.id)).resolves.toBeUndefined();
  });

  it("answers 404 rather than 403 when the event does not exist", async () => {
    const { service } = setup();

    await expect(rejection(service.update(ORGANIZER_B, "event-404", { name: "x" }))).resolves.toMatchObject(
      { code: "NOT_FOUND", status: 404 },
    );
  });
});
