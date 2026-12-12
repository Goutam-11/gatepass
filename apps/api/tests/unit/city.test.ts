import { describe, expect, it } from "vitest";
import { deriveCity, MAX_CITY_LENGTH } from "../../src/events/city.js";

/**
 * D33: one rule, stated once. The city is the venue's last comma-separated
 * segment, trimmed; a venue with no comma is its own city. Every create, every
 * patch that moves a venue and every seeded row go through this function, so
 * the rule cannot drift between them.
 */
describe("deriveCity", () => {
  it("takes the last comma-separated segment", () => {
    expect(deriveCity("Jawahar Kala Kendra, Jaipur")).toBe("Jaipur");
    expect(deriveCity("The Grand Hall, MG Road, Bengaluru")).toBe("Bengaluru");
  });

  it("trims the segment", () => {
    expect(deriveCity("Albert Hall Museum ,  Jaipur  ")).toBe("Jaipur");
  });

  it("stands a single-segment venue in for its own city", () => {
    expect(deriveCity("Pune Convention Centre")).toBe("Pune Convention Centre");
  });

  it("falls back to the venue itself when the last segment is empty", () => {
    // A venue ending in a comma has no city in it, so the venue stands in for
    // its own city — trailing comma and all. That is the same COALESCE the
    // migration runs, and matching it is the point: one rule, two places.
    expect(deriveCity("Some Hall, ")).toBe("Some Hall,");
    expect(deriveCity("Some Hall,")).toBe("Some Hall,");
  });

  it("clamps to the column's width, so a long venue cannot fail a legal create", () => {
    const derived = deriveCity(`Hall, ${"x".repeat(100)}`);

    expect(derived).toHaveLength(MAX_CITY_LENGTH);
  });
});
