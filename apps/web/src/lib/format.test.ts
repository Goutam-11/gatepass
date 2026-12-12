import { describe, expect, it } from "vitest";
import { formatINR, formatIST, formatISTDay, formatShortDate, isStarted } from "./format";

describe("formatIST — D15, one helper for the whole client", () => {
  it("renders a UTC instant as Asia/Kolkata date and 12-hour time", () => {
    expect(formatIST("2027-02-14T13:30:00.000Z")).toBe("14 Feb 2027 · 7:00 PM");
  });

  it("rolls the date over when IST has crossed midnight", () => {
    expect(formatIST("2027-02-14T20:00:00.000Z")).toBe("15 Feb 2027 · 1:30 AM");
  });

  it("renders the card eyebrow as day and upper-case month", () => {
    expect(formatISTDay("2027-02-14T13:30:00.000Z")).toBe("14 FEB");
  });

  it("renders a short date for cancellation copy", () => {
    expect(formatShortDate("2026-12-12T08:32:58.311Z")).toBe("12 Dec");
  });

  it("abbreviates every month to three letters, September included", () => {
    // en-GB spells September "Sept"; the design pass uses a fixed three-letter
    // month everywhere so dates line up in a dense card grid.
    expect(formatIST("2027-09-15T13:30:00.000Z")).toBe("15 Sep 2027 · 7:00 PM");
    expect(formatISTDay("2027-09-15T13:30:00.000Z")).toBe("15 SEP");
    expect(formatShortDate("2026-09-12T08:32:58.311Z")).toBe("12 Sep");
  });
});

describe("formatINR — D14, integer paise to en-IN rupees", () => {
  it("renders whole rupees with Indian digit grouping", () => {
    expect(formatINR(149900)).toBe("₹1,499");
    expect(formatINR(429496728)).toBe("₹42,94,967.28");
  });

  it("keeps paise when the amount is not a whole rupee", () => {
    expect(formatINR(149950)).toBe("₹1,499.50");
    expect(formatINR(0)).toBe("₹0");
  });
});

describe("isStarted", () => {
  it("is true at or after the start instant and false before it", () => {
    const noon = new Date("2027-02-14T12:00:00.000Z");
    expect(isStarted("2027-02-14T13:30:00.000Z", noon)).toBe(false);
    expect(isStarted("2027-02-14T12:00:00.000Z", noon)).toBe(true);
    expect(isStarted("2027-02-14T11:00:00.000Z", noon)).toBe(true);
  });
});
