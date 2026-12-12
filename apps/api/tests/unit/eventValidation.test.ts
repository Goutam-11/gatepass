import { describe, expect, it } from "vitest";
import {
  assertEventCreate,
  assertEventUpdate,
  assertSeatIncrease,
  parseEventQuery,
} from "../../src/events/validation.js";
import { fixedClock } from "../../src/lib/clock.js";
import { DomainError } from "../../src/lib/errors.js";

const NOW = fixedClock("2027-01-01T00:00:00.000Z").now();

const VALID_CREATE = {
  code: " gp-neon-nights ",
  name: "Neon Nights: Synthwave Live",
  venue: "Jawahar Kala Kendra, Jaipur",
  category: "concert",
  startsAt: "2027-02-14T13:30:00.000Z",
  pricePaise: 149900,
  seatsTotal: 240,
};

/** The body is untrusted, so every rejection is asserted by code and field, not by prose. */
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

describe("assertEventCreate", () => {
  it("normalises the code and turns startsAt into a Date", () => {
    const draft = assertEventCreate(VALID_CREATE, NOW);

    expect(draft).toMatchObject({
      code: "GP-NEON-NIGHTS",
      name: "Neon Nights: Synthwave Live",
      venue: "Jawahar Kala Kendra, Jaipur",
      category: "concert",
      pricePaise: 149900,
      seatsTotal: 240,
      imageUrl: null,
    });
    expect(draft.startsAt).toBeInstanceOf(Date);
    expect(draft.startsAt.toISOString()).toBe("2027-02-14T13:30:00.000Z");
  });

  it("rejects a body that is not an object", () => {
    expect(domainErrorOf(() => assertEventCreate("nope", NOW))).toMatchObject({
      code: "VALIDATION",
      status: 400,
    });
    expect(domainErrorOf(() => assertEventCreate(null, NOW)).code).toBe("VALIDATION");
  });

  it("rejects a code that cannot survive the unique index normalisation", () => {
    expect(domainErrorOf(() => assertEventCreate({ ...VALID_CREATE, code: "ab" }, NOW))).toMatchObject(
      { code: "EVENT_CODE_INVALID", fields: { code: expect.stringContaining("4-32") } },
    );
  });

  it.each([
    ["name", { name: "   " }],
    ["venue", { venue: "" }],
    ["category", { category: "rave" }],
    ["startsAt", { startsAt: "not-a-date" }],
    ["pricePaise", { pricePaise: -1 }],
    ["pricePaise", { pricePaise: 1234.5 }],
    ["seatsTotal", { seatsTotal: 0 }],
    ["seatsTotal", { seatsTotal: "240" }],
  ])("rejects an invalid %s (%o)", (field, override) => {
    const error = domainErrorOf(() => assertEventCreate({ ...VALID_CREATE, ...override }, NOW));

    expect(error.code).toBe("VALIDATION");
    expect(error.status).toBe(400);
    expect(error.fields).toHaveProperty(field);
  });

  it("rejects a startsAt that is not in the future, including exactly now", () => {
    expect(
      domainErrorOf(() =>
        assertEventCreate({ ...VALID_CREATE, startsAt: "2026-12-31T23:59:59.999Z" }, NOW),
      ).fields,
    ).toEqual({ startsAt: "must be in the future" });

    expect(
      domainErrorOf(() =>
        assertEventCreate({ ...VALID_CREATE, startsAt: NOW.toISOString() }, NOW),
      ).fields,
    ).toEqual({ startsAt: "must be in the future" });
  });

  it("accepts an https imageUrl and rejects anything else", () => {
    expect(
      assertEventCreate({ ...VALID_CREATE, imageUrl: "https://cdn.example.com/a.jpg" }, NOW)
        .imageUrl,
    ).toBe("https://cdn.example.com/a.jpg");

    const insecure = domainErrorOf(() =>
      assertEventCreate({ ...VALID_CREATE, imageUrl: "http://cdn.example.com/a.jpg" }, NOW),
    );
    expect(insecure.fields).toEqual({ imageUrl: "must be an https URL" });

    const tooLong = domainErrorOf(() =>
      assertEventCreate({ ...VALID_CREATE, imageUrl: `https://e.com/${"a".repeat(2048)}` }, NOW),
    );
    expect(tooLong.fields).toEqual({ imageUrl: "must be at most 2048 characters" });
  });

  it("refuses a paise or seat count that would overflow Postgres int4", () => {
    // 2 147 483 648 is int4 max + 1. Left unchecked, the insert or the search
    // fails inside Postgres and the caller gets a 500 from a public endpoint.
    expect(
      domainErrorOf(() => assertEventCreate({ ...VALID_CREATE, pricePaise: 2_147_483_648 }, NOW))
        .fields,
    ).toEqual({ pricePaise: "must be at most 2147483647" });

    expect(
      domainErrorOf(() => assertEventCreate({ ...VALID_CREATE, seatsTotal: 2_147_483_648 }, NOW))
        .fields,
    ).toEqual({ seatsTotal: "must be at most 2147483647" });
  });

  it("refuses a price whose ten-ticket total would overflow the booking column", () => {
    // total_paise is INTEGER and a booking may take ten tickets, so a price above
    // int4 max / 10 makes a legal purchase 500 inside Postgres. The ceiling is
    // derived, not chosen.
    const tooExpensive = domainErrorOf(() =>
      assertEventCreate({ ...VALID_CREATE, pricePaise: 214748365 }, NOW),
    );
    expect(tooExpensive.fields).toEqual({ pricePaise: "must be at most 214748364" });

    expect(
      assertEventCreate({ ...VALID_CREATE, pricePaise: 214748364 }, NOW).pricePaise,
    ).toBe(214748364);
  });

  it("treats an omitted imageUrl as null", () => {
    expect(assertEventCreate({ ...VALID_CREATE, imageUrl: undefined }, NOW).imageUrl).toBeNull();
    expect(assertEventCreate({ ...VALID_CREATE, imageUrl: null }, NOW).imageUrl).toBeNull();
  });
});

describe("assertEventUpdate", () => {
  it("returns only the fields that were sent, leaving the rest untouched", () => {
    const patch = assertEventUpdate({ name: "  Neon Nights (Encore) " }, NOW);

    expect(patch).toEqual({ name: "Neon Nights (Encore)" });
    expect("venue" in patch).toBe(false);
    expect("seatsTotal" in patch).toBe(false);
  });

  it("re-derives the city when the patch moves the venue and names no city", () => {
    expect(assertEventUpdate({ venue: "NSCI Dome, Mumbai" }, NOW)).toEqual({
      venue: "NSCI Dome, Mumbai",
      city: "Mumbai",
    });
  });

  it("uses the city a patch names, trimmed, even with a new venue", () => {
    expect(assertEventUpdate({ venue: "NSCI Dome, Mumbai", city: " Thane " }, NOW)).toEqual({
      venue: "NSCI Dome, Mumbai",
      city: "Thane",
    });
  });

  it("leaves the city alone when the patch does not touch the venue", () => {
    const patch = assertEventUpdate({ name: "Kept" }, NOW);

    expect(patch).toEqual({ name: "Kept" });
    // Absent, not `undefined`: a partial update must not blank the column.
    expect("city" in patch).toBe(false);
  });

  it("refuses a city that cannot fit the column, and ignores a blank one", () => {
    expect(
      domainErrorOf(() => assertEventUpdate({ city: "x".repeat(81) }, NOW)).fields,
    ).toEqual({ city: "must be at most 80 characters" });
    expect(assertEventUpdate({ city: "   ", name: "Kept" }, NOW)).toEqual({ name: "Kept" });
  });

  it("normalises a supplied code", () => {
    expect(assertEventUpdate({ code: " gp-neon-2027 " }, NOW)).toEqual({ code: "GP-NEON-2027" });
  });

  it("validates every supplied field with the same rules as create", () => {
    expect(domainErrorOf(() => assertEventUpdate({ category: "rave" }, NOW)).fields).toHaveProperty(
      "category",
    );
    expect(
      domainErrorOf(() => assertEventUpdate({ startsAt: "2026-01-01T00:00:00.000Z" }, NOW)).fields,
    ).toEqual({ startsAt: "must be in the future" });
    expect(domainErrorOf(() => assertEventUpdate({ pricePaise: -5 }, NOW)).fields).toHaveProperty(
      "pricePaise",
    );
    expect(domainErrorOf(() => assertEventUpdate({ name: "" }, NOW)).fields).toEqual({
      name: "is required",
    });
  });

  it("refuses a price that would overflow Postgres int4", () => {
    expect(domainErrorOf(() => assertEventUpdate({ pricePaise: 2_147_483_648 }, NOW)).fields).toEqual(
      { pricePaise: "must be at most 2147483647" },
    );
  });

  it("refuses an update price whose ten-ticket total would overflow", () => {
    expect(
      domainErrorOf(() => assertEventUpdate({ pricePaise: 214748365 }, NOW)).fields,
    ).toEqual({ pricePaise: "must be at most 214748364" });
  });

  it("refuses to change seatsTotal through an update", () => {
    const error = domainErrorOf(() => assertEventUpdate({ seatsTotal: 500 }, NOW));

    expect(error.code).toBe("VALIDATION");
    expect(error.fields).toEqual({
      seatsTotal: "cannot be changed here; use POST /api/events/:id/add-seats",
    });
  });

  it("rejects a body with nothing updatable in it", () => {
    expect(domainErrorOf(() => assertEventUpdate({}, NOW)).code).toBe("VALIDATION");
    expect(
      domainErrorOf(() => assertEventUpdate({ organizerId: "someone-else" }, NOW)).code,
    ).toBe("VALIDATION");
  });

  it("ignores keys the caller may not set", () => {
    const patch = assertEventUpdate(
      { name: "Kept", organizerId: "someone-else", seatsAvailable: 0, id: "forged" },
      NOW,
    );

    expect(patch).toEqual({ name: "Kept" });
  });

  it("lets an organizer clear the image with an explicit null", () => {
    expect(assertEventUpdate({ imageUrl: null }, NOW)).toEqual({ imageUrl: null });
  });
});

describe("parseEventQuery", () => {
  it("defaults to page 1, page size 12 and an empty filter", () => {
    expect(parseEventQuery({})).toEqual({ filter: {}, page: { page: 1, pageSize: 12 } });
    expect(parseEventQuery(undefined)).toEqual({ filter: {}, page: { page: 1, pageSize: 12 } });
  });

  it("parses every filter, trimming text and converting dates and paise", () => {
    const { filter } = parseEventQuery({
      q: "  neon  ",
      venue: " Jawahar ",
      city: " Jaipur ",
      category: "concert",
      from: "2027-02-01T00:00:00.000Z",
      to: "2027-03-01T00:00:00.000Z",
      minPrice: "100000",
      maxPrice: "200000",
    });

    expect(filter).toEqual({
      q: "neon",
      venue: "Jawahar",
      city: "Jaipur",
      category: "concert",
      from: new Date("2027-02-01T00:00:00.000Z"),
      to: new Date("2027-03-01T00:00:00.000Z"),
      minPrice: 100000,
      maxPrice: 200000,
    });
  });

  it("drops empty strings instead of filtering on them", () => {
    expect(parseEventQuery({ q: "   ", venue: "" }).filter).toEqual({});
    // An empty city is "no filter", exactly like the other optional filters.
    expect(parseEventQuery({ city: "" }).filter).toEqual({});
    expect(parseEventQuery({ city: "   " }).filter).toEqual({});
  });

  it("clamps pageSize above the ceiling and falls back for nonsense", () => {
    expect(parseEventQuery({ pageSize: "100" }).page.pageSize).toBe(48);
    expect(parseEventQuery({ pageSize: "48" }).page.pageSize).toBe(48);
    expect(parseEventQuery({ pageSize: "13" }).page.pageSize).toBe(13);
    expect(parseEventQuery({ pageSize: "0" }).page.pageSize).toBe(12);
    expect(parseEventQuery({ pageSize: "-4" }).page.pageSize).toBe(12);
    expect(parseEventQuery({ pageSize: "many" }).page.pageSize).toBe(12);
    expect(parseEventQuery({ pageSize: ["12", "24"] }).page.pageSize).toBe(12);
  });

  it("never asks for a page below one", () => {
    expect(parseEventQuery({ page: "0" }).page.page).toBe(1);
    expect(parseEventQuery({ page: "-2" }).page.page).toBe(1);
    expect(parseEventQuery({ page: "second" }).page.page).toBe(1);
    expect(parseEventQuery({ page: "7" }).page.page).toBe(7);
  });

  it.each([
    ["category", { category: "rave" }],
    ["from", { from: "yesterday" }],
    ["to", { to: "2027-13-01T00:00:00.000Z" }],
    ["minPrice", { minPrice: "-1" }],
    ["maxPrice", { maxPrice: "1.5" }],
  ])("rejects an invalid %s", (field, query) => {
    const error = domainErrorOf(() => parseEventQuery(query));

    expect(error.code).toBe("VALIDATION");
    expect(error.fields).toHaveProperty(field);
  });

  it("rejects a paise bound that would overflow Postgres int4", () => {
    expect(
      domainErrorOf(() => parseEventQuery({ minPrice: "2147483648" })).fields,
    ).toEqual({ minPrice: "must be at most 2147483647" });

    expect(
      domainErrorOf(() => parseEventQuery({ maxPrice: "9999999999" })).fields,
    ).toEqual({ maxPrice: "must be at most 2147483647" });
  });

  it("rejects an inverted price or date window", () => {
    expect(
      domainErrorOf(() => parseEventQuery({ minPrice: "200000", maxPrice: "100000" })).fields,
    ).toEqual({ maxPrice: "must be greater than or equal to minPrice" });

    expect(
      domainErrorOf(() =>
        parseEventQuery({
          from: "2027-03-01T00:00:00.000Z",
          to: "2027-02-01T00:00:00.000Z",
        }),
      ).fields,
    ).toEqual({ to: "must be on or after from" });
  });
});

describe("assertSeatIncrease", () => {
  it("reads a whole, positive seat count", () => {
    expect(assertSeatIncrease({ seats: 40 })).toBe(40);
    expect(assertSeatIncrease({ seats: 10000 })).toBe(10000);
  });

  it.each([
    ["a missing count", {}],
    ["zero", { seats: 0 }],
    ["a negative count", { seats: -3 }],
    ["a fraction", { seats: 1.5 }],
    ["text", { seats: "40" }],
    ["a count over the per-request ceiling", { seats: 10001 }],
  ])("rejects %s with a field error", (_label, body) => {
    const error = domainErrorOf(() => assertSeatIncrease(body));

    expect(error.code).toBe("VALIDATION");
    expect(error.fields).toHaveProperty("seats");
  });

  it("rejects a body that is not an object", () => {
    expect(domainErrorOf(() => assertSeatIncrease(null)).code).toBe("VALIDATION");
  });
});
