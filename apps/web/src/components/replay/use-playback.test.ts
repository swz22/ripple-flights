import { describe, expect, it } from "vitest";
import { CRUISE_FACTOR, cruiseBoost } from "./use-playback";

describe("cruiseBoost", () => {
  const until = 600; // 10:00 AM

  it("runs the quiet hours fast", () => {
    expect(cruiseBoost(240, until)).toBe(CRUISE_FACTOR);
    expect(cruiseBoost(540, until)).toBe(CRUISE_FACTOR);
  });

  it("eases back to normal speed over the last hour", () => {
    expect(cruiseBoost(570, until)).toBeCloseTo(1 + (CRUISE_FACTOR - 1) / 2);
    expect(cruiseBoost(599, until)).toBeGreaterThan(1);
  });

  it("plays at normal speed once the story starts", () => {
    expect(cruiseBoost(600, until)).toBe(1);
    expect(cruiseBoost(900, until)).toBe(1);
  });
});
