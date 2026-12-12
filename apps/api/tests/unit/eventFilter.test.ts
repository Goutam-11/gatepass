import { describe, expect, it } from "vitest";
import { buildEventWhere } from "../../src/events/filter.js";

const NOW = new Date("2026-12-11T12:00:00.000Z");
const FEB_FIRST = new Date("2027-02-01T00:00:00.000Z");
const MAR_FIRST = new Date("2027-03-01T00:00:00.000Z");

/**
 * The builder is the only place where a filter becomes a query, so it is tested
 * as data: each filter must produce the predicate the plan promises, and the
 * "upcoming" rule must survive every combination.
 */
describe("buildEventWhere", () => {
  it("asks for nothing when it is given nothing", () => {
    expect(buildEventWhere({ filter: {} })).toEqual({});
  });

  it("always excludes events that have already started", () => {
    expect(buildEventWhere({ filter: {}, upcomingAfter: NOW })).toEqual({
      AND: [{ startsAt: { gt: NOW } }],
    });
  });

  it("matches q against the name OR the venue, case-insensitively", () => {
    expect(buildEventWhere({ filter: { q: "Neon" }, upcomingAfter: NOW })).toEqual({
      AND: [
        { startsAt: { gt: NOW } },
        {
          OR: [
            { name: { contains: "Neon", mode: "insensitive" } },
            { venue: { contains: "Neon", mode: "insensitive" } },
          ],
        },
      ],
    });
  });

  it("matches venue as a case-insensitive contains", () => {
    expect(buildEventWhere({ filter: { venue: "jaipur" }, upcomingAfter: NOW })).toEqual({
      AND: [
        { startsAt: { gt: NOW } },
        { venue: { contains: "jaipur", mode: "insensitive" } },
      ],
    });
  });

  it("matches city exactly, case-insensitively, and not as a fragment", () => {
    expect(buildEventWhere({ filter: { city: "Jaipur" }, upcomingAfter: NOW })).toEqual({
      AND: [
        { startsAt: { gt: NOW } },
        { city: { equals: "Jaipur", mode: "insensitive" } },
      ],
    });

    // `equals`, not `contains`: "Jai" is not a city anyone can filter on.
    expect(buildEventWhere({ filter: { city: "Jai" } })).toEqual({
      AND: [{ city: { equals: "Jai", mode: "insensitive" } }],
    });
  });

  it("matches category exactly", () => {
    expect(buildEventWhere({ filter: { category: "concert" }, upcomingAfter: NOW })).toEqual({
      AND: [{ startsAt: { gt: NOW } }, { category: "concert" }],
    });
  });

  it("treats the date window as inclusive on both ends", () => {
    expect(
      buildEventWhere({ filter: { from: FEB_FIRST, to: MAR_FIRST }, upcomingAfter: NOW }),
    ).toEqual({
      AND: [
        { startsAt: { gt: NOW } },
        { startsAt: { gte: FEB_FIRST, lte: MAR_FIRST } },
      ],
    });

    expect(buildEventWhere({ filter: { from: FEB_FIRST } })).toEqual({
      AND: [{ startsAt: { gte: FEB_FIRST } }],
    });

    expect(buildEventWhere({ filter: { to: MAR_FIRST } })).toEqual({
      AND: [{ startsAt: { lte: MAR_FIRST } }],
    });
  });

  it("treats the price window as inclusive paise bounds", () => {
    expect(buildEventWhere({ filter: { minPrice: 100000, maxPrice: 300000 } })).toEqual({
      AND: [{ pricePaise: { gte: 100000, lte: 300000 } }],
    });

    expect(buildEventWhere({ filter: { minPrice: 0 } })).toEqual({
      AND: [{ pricePaise: { gte: 0 } }],
    });

    expect(buildEventWhere({ filter: { maxPrice: 300000 } })).toEqual({
      AND: [{ pricePaise: { lte: 300000 } }],
    });
  });

  it("composes every filter into one AND, with q as the only OR", () => {
    const where = buildEventWhere({
      filter: {
        q: "neon",
        venue: "jaipur",
        city: "Jaipur",
        category: "concert",
        from: FEB_FIRST,
        to: MAR_FIRST,
        minPrice: 100000,
        maxPrice: 300000,
      },
      upcomingAfter: NOW,
    });

    expect(where).toEqual({
      AND: [
        { startsAt: { gt: NOW } },
        {
          OR: [
            { name: { contains: "neon", mode: "insensitive" } },
            { venue: { contains: "neon", mode: "insensitive" } },
          ],
        },
        { venue: { contains: "jaipur", mode: "insensitive" } },
        { city: { equals: "Jaipur", mode: "insensitive" } },
        { category: "concert" },
        { startsAt: { gte: FEB_FIRST, lte: MAR_FIRST } },
        { pricePaise: { gte: 100000, lte: 300000 } },
      ],
    });
  });

  it("scopes to one organizer, and does not hide their past events", () => {
    expect(buildEventWhere({ filter: {}, organizerId: "organizer-a" })).toEqual({
      AND: [{ organizerId: "organizer-a" }],
    });
  });
});

/**
 * Prisma's `contains` becomes `ILIKE '%' || $1 || '%'`, so a raw percent or
 * underscore in user input is a wildcard: q=% would match the whole catalogue.
 * Escaping keeps a literal search literal (found against the deployed Worker,
 * where q=% returned every upcoming event).
 */
describe("buildEventWhere — literal text", () => {
  it("escapes LIKE wildcards in q and venue", () => {
    expect(buildEventWhere({ filter: { q: "100% Live" } })).toEqual({
      AND: [
        {
          OR: [
            { name: { contains: "100\\% Live", mode: "insensitive" } },
            { venue: { contains: "100\\% Live", mode: "insensitive" } },
          ],
        },
      ],
    });

    expect(buildEventWhere({ filter: { venue: "hall_a" } })).toEqual({
      AND: [{ venue: { contains: "hall\\_a", mode: "insensitive" } }],
    });
  });

  it("escapes the escape character itself", () => {
    expect(buildEventWhere({ filter: { q: "back\\slash" } })).toEqual({
      AND: [
        {
          OR: [
            { name: { contains: "back\\\\slash", mode: "insensitive" } },
            { venue: { contains: "back\\\\slash", mode: "insensitive" } },
          ],
        },
      ],
    });
  });
});
