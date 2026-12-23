import { describe, expect, it } from "vitest";
import day from "../../../public/replay/2026-06-07.json";
import { rippleArcs, US_BORDERS, US_OUTLINE } from "./arcs";
import type { ReplayDay } from "./types";

describe("rippleArcs", () => {
  const { arcs, source } = rippleArcs(day as unknown as ReplayDay);

  it("draws the day's main chains in departure order", () => {
    expect(arcs.length).toBeGreaterThan(100);
    expect(arcs.every((a, i) => i === 0 || a.at >= arcs[i - 1].at)).toBe(true);
    expect(arcs[0].d).toMatch(/^M[\d.]+,[\d.]+Q/);
  });

  it("starts from the source airport", () => {
    expect(source).not.toBeNull();
  });
});

describe("US shapes", () => {
  it("stay small enough to inline in a page", () => {
    expect(US_OUTLINE.length + US_BORDERS.length).toBeLessThan(100_000);
  });
});
