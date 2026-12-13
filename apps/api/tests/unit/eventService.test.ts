import { describe, expect, it } from "vitest";
import { createEventService } from "../../src/events/service.js";
import type { Actor, EventRecord } from "../../src/events/types.js";
import { fixedClock } from "../../src/lib/clock.js";
import { DomainError } from "../../src/lib/errors.js";
import { FakeEventRepository } from "../support/fakeEvents.js";

const NOW = fixedClock("2026-12-11T12:00:00.000Z");
const ORGANIZER: Actor = { id: "organizer-a", role: "ORGANIZER" };
const ADMIN: Actor = { id: "admin-1", role: "ADMIN" };
const USER: Actor = { id: "user-1", role: "USER" };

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

  it("moves the city with the venue when the patch names no city", async () => {
    const { service, event } = seeded();

    const updated = await service.update(ORGANIZER, event.id, { venue: "NSCI Dome, Mumbai" });

    expect(updated).toMatchObject({ venue: "NSCI Dome, Mumbai", city: "Mumbai" });
  });

  it("keeps the city when a patch touches neither the venue nor the city", async () => {
    const { service, event } = seeded();

    const updated = await service.update(ORGANIZER, event.id, { name: "Neon Nights (Encore)" });

    expect(updated.city).toBe("Jaipur");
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

  it("answers 404 for a malformed id without asking the store", async () => {
    const { events, service } = setup();

    // The deployed Worker answered this with a 500: a non-uuid reaches Postgres
    // as a `uuid` parameter and the driver raises before findById can return
    // null. The shape is refused before the read, exactly like the by-id GET.
    const error = await rejection(service.update(ORGANIZER, "does-not-exist", { name: "x" }));

    expect(error).toMatchObject({ code: "NOT_FOUND", status: 404 });
    expect(error.message).toBe("No such event.");
    expect(events.findByIdCalls).toBe(0);
    expect(events.updateCalls).toBe(0);
  });
});

describe("updateEvent — the row vanished mid-request", () => {
  it("answers 404 when the write finds nothing", async () => {
    const { events, service, event } = seeded();
    events.update = () => Promise.resolve(null);

    await expect(rejection(service.update(ORGANIZER, event.id, { name: "Gone" }))).resolves.toMatchObject(
      { code: "NOT_FOUND", status: 404 },
    );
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

  it("answers 404 for a malformed id without asking the store", async () => {
    const { events, service } = setup();

    const error = await rejection(service.remove(ORGANIZER, "does-not-exist"));

    expect(error).toMatchObject({ code: "NOT_FOUND", status: 404 });
    expect(error.message).toBe("No such event.");
    expect(events.findByIdCalls).toBe(0);
  });
});

describe("deleteEvent — the event has bookings", () => {
  it("answers 409 EVENT_HAS_BOOKINGS instead of destroying them", async () => {
    const { events, service, event } = seeded();
    events.blockedByBookings = true;

    await expect(rejection(service.remove(ORGANIZER, event.id))).resolves.toMatchObject({
      code: "EVENT_HAS_BOOKINGS",
      status: 409,
    });
  });

  it("treats a row that vanished during the delete as already gone", async () => {
    const { events, service, event } = seeded();
    events.blockedByBookings = true;

    // The ownership read still finds it; the read after the refused delete does
    // not, because a concurrent delete won the race.
    let reads = 0;
    events.findById = () => Promise.resolve(reads++ === 0 ? event : null);

    await expect(service.remove(ORGANIZER, event.id)).resolves.toBeUndefined();
  });

  it("still deletes an event nobody booked", async () => {
    const { events, service, event } = seeded();

    await service.remove(ORGANIZER, event.id);

    expect(events.rows).toHaveLength(0);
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

type SeedRow = Partial<Parameters<FakeEventRepository["seed"]>[0]> & { code: string };

const CATALOGUE: SeedRow[] = [
  {
    code: "GP-ONE",
    name: "Alpha Neon",
    venue: "Jawahar Kala Kendra, Jaipur",
    category: "concert",
    startsAt: new Date("2027-02-01T00:00:00.000Z"),
    pricePaise: 100000,
    organizerId: "organizer-a",
  },
  {
    code: "GP-TWO",
    name: "Bravo Beats",
    venue: "NSCI Dome, Mumbai",
    category: "conference",
    startsAt: new Date("2027-02-02T00:00:00.000Z"),
    pricePaise: 200000,
    organizerId: "organizer-a",
  },
  {
    code: "GP-THREE",
    name: "Charlie Cup",
    venue: "Sawai Mansingh Stadium, Jaipur",
    category: "sports",
    startsAt: new Date("2027-02-03T00:00:00.000Z"),
    pricePaise: 300000,
    organizerId: "organizer-b",
  },
  {
    code: "GP-FOUR",
    name: "Delta Drama",
    venue: "Kamani Auditorium, Delhi",
    category: "theatre",
    startsAt: new Date("2027-02-04T00:00:00.000Z"),
    pricePaise: 400000,
    organizerId: "organizer-b",
  },
  {
    code: "GP-FIVE",
    name: "Echo Expo",
    venue: "Pune Convention Centre",
    category: "other",
    startsAt: new Date("2027-02-05T00:00:00.000Z"),
    pricePaise: 500000,
    organizerId: "organizer-a",
  },
];

const PAST: SeedRow = {
  code: "GP-PAST",
  name: "Yesterday Fest",
  venue: "Jawahar Kala Kendra, Jaipur",
  startsAt: new Date("2026-01-01T00:00:00.000Z"),
  organizerId: "organizer-a",
};

function catalogue() {
  const context = setup();
  for (const row of [...CATALOGUE, PAST]) {
    context.events.seed(row);
  }
  return context;
}

const codes = (result: { data: { code: string }[] }) => result.data.map((event) => event.code);

describe("listEvents", () => {
  it("returns upcoming events soonest first inside the page envelope", async () => {
    const { service } = catalogue();

    const result = await service.list({});

    expect(codes(result)).toEqual(["GP-ONE", "GP-TWO", "GP-THREE", "GP-FOUR", "GP-FIVE"]);
    expect(result.meta).toEqual({ page: 1, pageSize: 12, total: 5 });
  });

  it("hides events that have already started", async () => {
    const { service } = catalogue();

    const result = await service.list({ page: "1" });

    expect(codes(result)).toEqual(["GP-ONE", "GP-TWO", "GP-THREE", "GP-FOUR", "GP-FIVE"]);
    expect(result.meta.total).toBe(5);
  });

  it("shares its filter vocabulary with search", async () => {
    const { service } = catalogue();

    const listed = await service.list({ q: "jaipur", category: "sports" });
    const searched = await service.search({ q: "jaipur", category: "sports" });

    expect(codes(listed)).toEqual(["GP-THREE"]);
    expect(searched).toEqual(listed);
  });
});

describe("searchEvents", () => {
  it("matches q against the name or the venue, ignoring case", async () => {
    const { service } = catalogue();

    await expect(service.search({ q: "NEON" })).resolves.toMatchObject({ meta: { total: 1 } });
    expect(codes(await service.search({ q: "NEON" }))).toEqual(["GP-ONE"]);
    expect(codes(await service.search({ q: "jaipur" }))).toEqual(["GP-ONE", "GP-THREE"]);
  });

  it("matches a venue fragment", async () => {
    const { service } = catalogue();

    expect(codes(await service.search({ venue: "mumbai" }))).toEqual(["GP-TWO"]);
  });

  it("filters by city exactly, ignoring case", async () => {
    const { service } = catalogue();

    expect(codes(await service.search({ city: "JAIPUR" }))).toEqual(["GP-ONE", "GP-THREE"]);
    expect(codes(await service.search({ city: "mumbai" }))).toEqual(["GP-TWO"]);
    // Exact, not a fragment: a prefix of a real city matches nothing.
    expect(codes(await service.search({ city: "Jai" }))).toEqual([]);
  });

  it("combines the city with the other filters", async () => {
    const { service } = catalogue();

    expect(codes(await service.search({ city: "jaipur", category: "sports" }))).toEqual([
      "GP-THREE",
    ]);
    expect(codes(await service.list({ city: "jaipur", category: "concert" }))).toEqual(["GP-ONE"]);
  });

  it("matches a category exactly", async () => {
    const { service } = catalogue();

    expect(codes(await service.search({ category: "sports" }))).toEqual(["GP-THREE"]);
  });

  it("matches an inclusive date window", async () => {
    const { service } = catalogue();

    expect(
      codes(
        await service.search({
          from: "2027-02-02T00:00:00.000Z",
          to: "2027-02-03T00:00:00.000Z",
        }),
      ),
    ).toEqual(["GP-TWO", "GP-THREE"]);
  });

  it("matches an inclusive price window in paise", async () => {
    const { service } = catalogue();

    expect(codes(await service.search({ minPrice: "200000", maxPrice: "300000" }))).toEqual([
      "GP-TWO",
      "GP-THREE",
    ]);
  });

  it("combines every filter at once", async () => {
    const { service } = catalogue();

    expect(
      codes(
        await service.search({
          q: "jaipur",
          venue: "stadium",
          category: "sports",
          from: "2027-02-01T00:00:00.000Z",
          to: "2027-02-28T00:00:00.000Z",
          minPrice: "250000",
          maxPrice: "350000",
        }),
      ),
    ).toEqual(["GP-THREE"]);
  });

  it("returns an empty first page when nothing matches", async () => {
    const { service } = catalogue();

    await expect(service.search({ q: "nothing-matches" })).resolves.toEqual({
      data: [],
      meta: { page: 1, pageSize: 12, total: 0 },
    });
  });
});

describe("pagination", () => {
  it("defaults to a dozen per page", async () => {
    const { service } = catalogue();

    await expect(service.search({})).resolves.toMatchObject({ meta: { page: 1, pageSize: 12 } });
  });

  it("pages through the results", async () => {
    const { service } = catalogue();

    const second = await service.search({ page: "2", pageSize: "2" });

    expect(codes(second)).toEqual(["GP-THREE", "GP-FOUR"]);
    expect(second.meta).toEqual({ page: 2, pageSize: 2, total: 5 });
  });

  it("clamps a page beyond the end to the last page", async () => {
    const { service } = catalogue();

    const beyond = await service.search({ page: "99", pageSize: "2" });

    expect(beyond.meta).toEqual({ page: 3, pageSize: 2, total: 5 });
    expect(codes(beyond)).toEqual(["GP-FIVE"]);
  });

  it("reads the total and the requested page at the same time", async () => {
    const { service, events } = catalogue();
    const order: string[] = [];
    const realCount = events.count.bind(events);
    const realPage = events.page.bind(events);
    let countSettled = false;

    events.count = async (query) => {
      const total = await realCount(query);
      countSettled = true;
      return total;
    };
    events.page = async (query, window) => {
      // The page is requested while the count is still in flight; sequential
      // code would only ask after the count had come back.
      order.push(countSettled ? "page-after-count" : "page-with-count");
      return realPage(query, window);
    };

    await service.search({ page: "1", pageSize: "2" });

    expect(order).toEqual(["page-with-count"]);
  });

  it("asks for the page once more only when it was past the end", async () => {
    const { service, events } = catalogue();
    const skips: number[] = [];
    const realPage = events.page.bind(events);

    events.page = async (query, window) => {
      skips.push(window.skip);
      return realPage(query, window);
    };

    const first = await service.search({ page: "1", pageSize: "2" });
    expect(first.data).toHaveLength(2);
    expect(skips).toEqual([0]);

    const beyond = await service.search({ page: "99", pageSize: "2" });
    expect(beyond.meta.page).toBe(3);
    expect(skips.slice(1)).toEqual([196, 4]);
  });

  it("does not ask again when the catalogue is empty", async () => {
    const events = new FakeEventRepository();
    const service = createEventService({ events, clock: NOW });
    const calls: number[] = [];
    const realPage = events.page.bind(events);

    events.page = async (query, window) => {
      calls.push(window.skip);
      return realPage(query, window);
    };

    const page = await service.search({ page: "3", pageSize: "12" });

    expect(page.meta).toEqual({ page: 1, pageSize: 12, total: 0 });
    expect(page.data).toEqual([]);
    expect(calls).toEqual([24]);
  });

  it("clamps pageSize above the ceiling instead of refusing it", async () => {
    const { service } = catalogue();

    const oversized = await service.search({ pageSize: "500" });

    expect(oversized.meta).toEqual({ page: 1, pageSize: 48, total: 5 });
    expect(oversized.data).toHaveLength(5);
  });

  it("reads page 0 as page 1", async () => {
    const { service } = catalogue();

    await expect(service.search({ page: "0" })).resolves.toMatchObject({ meta: { page: 1 } });
  });

  it("keeps page 1 when the result set is empty", async () => {
    const { service } = setup();

    await expect(service.search({ page: "7" })).resolves.toEqual({
      data: [],
      meta: { page: 1, pageSize: 12, total: 0 },
    });
  });
});

describe("myEvents", () => {
  it("returns only the caller's events, past ones included", async () => {
    const { service } = catalogue();

    const mine = await service.mine(ORGANIZER, {});

    expect(codes(mine)).toEqual(["GP-PAST", "GP-ONE", "GP-TWO", "GP-FIVE"]);
    expect(mine.meta).toEqual({ page: 1, pageSize: 12, total: 4 });
  });

  it("shows another organizer's events only to that organizer", async () => {
    const { service } = catalogue();

    expect(codes(await service.mine(ORGANIZER_B, {}))).toEqual(["GP-THREE", "GP-FOUR"]);
  });

  it("paginates the organizer's own list too", async () => {
    const { service } = catalogue();

    await expect(service.mine(ORGANIZER, { page: "2", pageSize: "3" })).resolves.toMatchObject({
      data: [expect.objectContaining({ code: "GP-FIVE" })],
      meta: { page: 2, pageSize: 3, total: 4 },
    });
  });

  it("gives an ADMIN every organizer's events, because an admin can manage them", async () => {
    const { service } = catalogue();

    // The console shows what the caller can edit and delete (D11). The seeded
    // admin owns nothing, so an organizer-id filter left them with an empty
    // console while the API happily let them manage every event.
    const mine = await service.mine(ADMIN, {});

    expect(codes(mine)).toEqual(["GP-PAST", "GP-ONE", "GP-TWO", "GP-THREE", "GP-FOUR", "GP-FIVE"]);
    expect(mine.meta).toEqual({ page: 1, pageSize: 12, total: 6 });
  });

  it("paginates the ADMIN's view over the whole catalogue", async () => {
    const { service } = catalogue();

    await expect(service.mine(ADMIN, { page: "2", pageSize: "4" })).resolves.toMatchObject({
      data: [
        expect.objectContaining({ code: "GP-FOUR" }),
        expect.objectContaining({ code: "GP-FIVE" }),
      ],
      meta: { page: 2, pageSize: 4, total: 6 },
    });
  });

  it("keeps a USER's list empty when the caller owns nothing", async () => {
    const { service } = catalogue();

    // A USER cannot publish, so they own no events: the admin widening must not
    // hand them the catalogue through the console route.
    await expect(service.mine(USER, {})).resolves.toEqual({
      data: [],
      meta: { page: 1, pageSize: 12, total: 0 },
    });
  });

  it("labels each ADMIN row with the owner's email", async () => {
    const { service } = catalogue();

    const mine = await service.mine(ADMIN, {});
    const rows = mine.data as (EventRecord & { organizerEmail?: string })[];

    // The ADMIN can manage anyone's event (D11), so the console has to be able
    // to say whose it is; the uuid in `organizerId` is not a human answer.
    expect(rows.find((row) => row.code === "GP-ONE")?.organizerEmail).toBe("a@gatepass.test");
    expect(rows.find((row) => row.code === "GP-THREE")?.organizerEmail).toBe("b@gatepass.test");
  });

  it("never puts an owner's address in an ORGANIZER's rows", async () => {
    const { service } = catalogue();

    const mine = await service.mine(ORGANIZER, {});

    // Absent, not null and not "": an organizer already knows who they are.
    expect(mine.data).not.toHaveLength(0);
    for (const row of mine.data) {
      expect(Object.hasOwn(row, "organizerEmail"), row.code).toBe(false);
    }
  });
});

describe("getEvent", () => {
  it("returns the event for a known id", async () => {
    const { service, event } = seeded();

    await expect(service.get(event.id)).resolves.toMatchObject({
      id: event.id,
      code: "GP-NEON-NIGHTS",
    });
  });

  it("answers 404 for an unknown id", async () => {
    const { service } = setup();

    const error = await rejection(service.get("11111111-1111-4111-8111-111111111111"));

    expect(error).toMatchObject({ code: "NOT_FOUND", status: 404 });
    expect(error.message).toBe("No such event.");
  });

  it("answers 404 for a malformed id without asking the store", async () => {
    const { events, service } = setup();

    // The deployed Worker answered this with a 500: a non-uuid went to Postgres
    // as a `uuid` parameter, the driver raised a cast error before findById
    // could return null, and the generic 500 handler swallowed it.
    const error = await rejection(service.get("does-not-exist"));

    expect(error).toMatchObject({ code: "NOT_FOUND", status: 404 });
    expect(error.message).toBe("No such event.");
    expect(events.findByIdCalls).toBe(0);
  });

  it("reads a past event too, because reading one event is not the upcoming list", async () => {
    const context = setup();
    const past = context.events.seed({
      code: "GP-PAST",
      startsAt: new Date("2026-01-01T00:00:00.000Z"),
    });

    await expect(context.service.get(past.id)).resolves.toMatchObject({ code: "GP-PAST" });
  });
});

describe("addSeats", () => {
  it("raises total and available together for the owner", async () => {
    const { service, event } = seeded();

    const updated = await service.addSeats(ORGANIZER, event.id, { seats: 40 });

    expect(updated).toMatchObject({ seatsTotal: 140, seatsAvailable: 140 });
  });

  it("adds to a partly sold event without inventing availability", async () => {
    const { service, event } = seeded();
    event.seatsAvailable = 30;

    const updated = await service.addSeats(ORGANIZER, event.id, { seats: 10 });

    expect(updated).toMatchObject({ seatsTotal: 110, seatsAvailable: 40 });
  });

  it("refuses organizer B on organizer A's event with 403 and writes nothing", async () => {
    const { events, service, event } = seeded();

    const error = await rejection(service.addSeats(ORGANIZER_B, event.id, { seats: 10 }));

    expect(error).toMatchObject({ code: "FORBIDDEN", status: 403 });
    expect(events.addSeatsCalls).toBe(0);
  });

  it("lets a platform ADMIN add seats to any event", async () => {
    const { service, event } = seeded();

    await expect(service.addSeats(ADMIN, event.id, { seats: 5 })).resolves.toMatchObject({
      seatsTotal: 105,
      seatsAvailable: 105,
    });
  });

  it("validates the count before writing", async () => {
    const { events, service, event } = seeded();

    const error = await rejection(service.addSeats(ORGANIZER, event.id, { seats: 0 }));

    expect(error.code).toBe("VALIDATION");
    expect(events.addSeatsCalls).toBe(0);
  });

  it("answers 404 when the event disappeared", async () => {
    const { service } = setup();

    await expect(rejection(service.addSeats(ORGANIZER, "event-404", { seats: 5 }))).resolves.toMatchObject(
      { code: "NOT_FOUND", status: 404 },
    );
  });

  it("answers 404 for a malformed id without asking the store", async () => {
    const { events, service } = setup();

    const error = await rejection(service.addSeats(ORGANIZER, "does-not-exist", { seats: 5 }));

    expect(error).toMatchObject({ code: "NOT_FOUND", status: 404 });
    expect(error.message).toBe("No such event.");
    expect(events.findByIdCalls).toBe(0);
    expect(events.addSeatsCalls).toBe(0);
  });
});
