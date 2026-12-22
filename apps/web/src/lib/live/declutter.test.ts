import { describe, expect, it } from "vitest";
import { declutter } from "./declutter";

const cell = { width: 80, height: 16 };

describe("declutter", () => {
  it("keeps one label per screen cell", () => {
    const points: [number, number][] = [
      [10, 10],
      [30, 12], // same cell as the first
      [100, 10],
      [10, 40],
    ];
    expect(declutter(points, (p) => p, cell)).toEqual([
      [10, 10],
      [100, 10],
      [10, 40],
    ]);
  });

  it("skips items that are off screen and respects the limit", () => {
    const points: ([number, number] | null)[] = [null, [0, 0], [200, 0], [400, 0]];
    expect(declutter(points, (p) => p, cell, 2)).toEqual([
      [0, 0],
      [200, 0],
    ]);
  });
});
