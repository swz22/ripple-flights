import { describe, expect, it } from "vitest";
import { visibleHours } from "./delay-heatmap";

const cell = (weekday: number, hour: number) => ({ weekday, hour, flights: 100, late_share: 0.2 });

describe("visibleHours", () => {
  it("skips hours that only have data on a day or two", () => {
    const cells = [
      cell(0, 0),
      ...[0, 1, 2, 3, 4].flatMap((d) => [cell(d, 5), cell(d, 6), cell(d, 8)]),
    ];
    expect(visibleHours(cells)).toEqual([5, 6, 7, 8]);
  });

  it("returns nothing when no hour has enough days", () => {
    expect(visibleHours([cell(0, 9)])).toEqual([]);
  });
});
