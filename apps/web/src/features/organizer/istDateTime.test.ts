import { describe, expect, it } from "vitest";
import { istLocalToUtc, utcToIstLocal } from "./istDateTime";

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

/**
 * The edit dialog has to seed a `datetime-local` from the stored ISO instant.
 * Reusing `istLocalToUtc`'s offset keeps the two directions from drifting, and
 * the round trip is the property that matters: opening the dialog and saving it
 * unchanged must not move the event in time.
 */
describe("utcToIstLocal", () => {
  it("renders a stored UTC instant as the IST wall clock a datetime-local wants", () => {
    expect(utcToIstLocal("2027-02-14T13:30:00.000Z")).toBe("2027-02-14T19:00");
  });

  it("round-trips what istLocalToUtc produced", () => {
    expect(utcToIstLocal(istLocalToUtc("2027-01-01T00:15"))).toBe("2027-01-01T00:15");
  });
});
