import { describe, expect, it } from "vitest";
import { bookingReference } from "./bookingReference";

/**
 * The booking's own reference. The API stores a UUID per booking and nothing
 * short; the panel derives one so two bookers of `GP-NEON-NIGHTS` can tell
 * their rows apart.
 */
describe("bookingReference — the booking's own short reference", () => {
  it("takes the first eight hex characters of the id, upper-cased", () => {
    expect(bookingReference("3f8a8f85-1b2c-4d5e-8f90-123456789abc")).toBe("#3F8A8F85");
    expect(bookingReference("B3C9D0A1-77E2-4F18-9C33-2A5F8E1D4B66")).toBe("#B3C9D0A1");
  });

  it("ignores separators and is the same on every read", () => {
    expect(bookingReference("ab-cd")).toBe("#ABCD");
    expect(bookingReference("ab-cd")).toBe(bookingReference("ab-cd"));
  });
});
