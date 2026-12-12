import { describe, expect, it } from "vitest";
import { placePopover } from "./popoverPlacement";

/** A 1440×1000 window and a 40px-tall trigger, anywhere the test needs it. */
function at(opts: { top: number; bottom: number }): { top: number; bottom: number } {
  return opts;
}

describe("placePopover — which side of the trigger a popover opens on", () => {
  it("opens below when the whole popover fits under the trigger", () => {
    expect(placePopover(at({ top: 100, bottom: 140 }), 300, 1000)).toBe("below");
  });

  it("opens above when below is short but above has room", () => {
    // 1000 - 760 - 6 = 234 below; 740 - 6 = 734 above.
    expect(placePopover(at({ top: 740, bottom: 780 }), 400, 1000)).toBe("above");
  });

  it("treats an exact fit as room, not as an overflow", () => {
    // below = 1000 - 200 - 6 = 794.
    expect(placePopover(at({ top: 160, bottom: 200 }), 794, 1000)).toBe("below");
  });

  it("picks the roomier side when neither side fits the whole popover", () => {
    // below = 1000 - 500 - 6 = 494; above = 460 - 6 = 454. Neither fits 500.
    expect(placePopover(at({ top: 460, bottom: 500 }), 500, 1000)).toBe("below");

    // below = 1000 - 780 - 6 = 214; above = 740 - 6 = 734. Neither fits 800.
    expect(placePopover(at({ top: 740, bottom: 780 }), 800, 1000)).toBe("above");
  });

  it("still opens below when the trigger is above the fold but the window is tiny", () => {
    expect(placePopover(at({ top: 20, bottom: 60 }), 400, 300)).toBe("below");
  });

  it("respects the gap it is asked for", () => {
    // viewport 900: below = 900 - 600 - 20 = 280; above = 400 - 20 = 380.
    expect(placePopover(at({ top: 400, bottom: 600 }), 280, 900, 20)).toBe("below");
    expect(placePopover(at({ top: 400, bottom: 600 }), 281, 900, 20)).toBe("above");
  });
});
