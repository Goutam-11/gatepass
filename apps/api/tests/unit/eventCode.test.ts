import { describe, expect, it } from "vitest";
import { normalizeEventCode } from "../../src/lib/eventCode.js";

describe("normalizeEventCode", () => {
  it("uppercases and trims", () => {
    expect(normalizeEventCode("  gp-neon-nights  ")).toBe("GP-NEON-NIGHTS");
  });

  it("accepts the shortest and longest legal codes", () => {
    expect(normalizeEventCode("AB12")).toBe("AB12");
    expect(normalizeEventCode("A".repeat(32))).toBe("A".repeat(32));
  });

  it.each([
    "ab1", // too short
    "A".repeat(33), // too long
    "GP NEON", // space
    "GP_NEON", // underscore
    "GP/NEON", // slash
    "GP@NEON", // symbol
    "", // empty
    "   ", // whitespace only
  ])("rejects %j", (code) => {
    expect(() => normalizeEventCode(code)).toThrowError(
      expect.objectContaining({ code: "EVENT_CODE_INVALID", status: 400 }),
    );
  });

  it.each([null, undefined, 42, {}, []])("rejects a non-string payload %j", (code) => {
    expect(() => normalizeEventCode(code)).toThrowError(
      expect.objectContaining({ code: "EVENT_CODE_INVALID" }),
    );
  });

  it("collapses a code that differs only by case to the same value", () => {
    expect(normalizeEventCode("gp-spring-27")).toBe(normalizeEventCode("GP-SPRING-27"));
  });
});
