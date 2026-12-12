import { describe, expect, it } from "vitest";
import { istLocalToUtc } from "./istDateTime";

/**
 * The two cases that break a naive `new Date(value)`: the plain conversion a
 * browser in Asia/Kolkata would also get right, and the one that crosses the
 * UTC date boundary, which exposes a browser-zone reading immediately.
 */
describe("istLocalToUtc", () => {
  it("reads a datetime-local value as IST and returns the UTC instant", () => {
    expect(istLocalToUtc("2027-05-01T19:00")).toBe("2027-05-01T13:30:00.000Z");
  });

  it("crosses the UTC date boundary when IST midnight has not passed midnight UTC", () => {
    expect(istLocalToUtc("2027-01-01T00:15")).toBe("2026-12-31T18:45:00.000Z");
  });
});
