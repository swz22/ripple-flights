import { describe, expect, it } from "vitest";
import { boxOf, fitBox, uncoveredRegion } from "./camera";

const rect = (left: number, top: number, width: number, height: number) =>
  ({ left, top, width, height, right: left + width, bottom: top + height }) as DOMRect;

describe("replay camera", () => {
  const area = rect(288, 76, 864, 600);

  it("uses the whole area when nothing covers it", () => {
    expect(uncoveredRegion(area, null)).toEqual({ left: 0, top: 0, width: 864, height: 600 });
    // A panel off to the side, not overlapping, changes nothing.
    expect(uncoveredRegion(area, rect(1200, 100, 200, 400)).width).toBe(864);
  });

  it("trims the side a panel covers, with a gap", () => {
    // Desktop: panel over the right edge.
    expect(uncoveredRegion(area, rect(1032, 196, 384, 540))).toEqual({
      left: 0,
      top: 0,
      width: 1032 - 288 - 16,
      height: 600,
    });
    // Phone: panel along the bottom.
    expect(uncoveredRegion(rect(0, 144, 390, 600), rect(12, 500, 366, 300)).height).toBe(
      500 - 144 - 16,
    );
  });

  it("centres a box in a region and fits it", () => {
    const size = { width: 800, height: 400 };
    const view = fitBox(
      { minX: 0, minY: 0, maxX: 200, maxY: 100 },
      { left: 0, top: 0, ...size },
      size,
      {
        margin: 0,
      },
    );
    expect(view.zoom).toBeCloseTo(2); // 4x: 200 wide fills 800
    expect(view.target).toEqual([100, 50]);
  });

  it("shifts the camera so the box lands in the middle of an off-centre region", () => {
    const size = { width: 800, height: 400 };
    // Left half only: the box should appear 200px left of the area's centre.
    const view = fitBox(
      { minX: 0, minY: 0, maxX: 100, maxY: 100 },
      { left: 0, top: 0, width: 400, height: 400 },
      size,
      {
        margin: 0,
      },
    );
    expect(view.zoom).toBeCloseTo(2);
    expect(view.target[0]).toBeCloseTo(50 + 200 / 4);
  });

  it("keeps the zoom within limits", () => {
    const size = { width: 800, height: 400 };
    const tiny = { minX: 0, minY: 0, maxX: 1, maxY: 1 };
    expect(fitBox(tiny, { left: 0, top: 0, ...size }, size, { maxZoom: 1 }).zoom).toBe(1);
  });

  it("finds the bounding box of paths", () => {
    expect(
      boxOf([
        [
          [1, 5],
          [3, 2],
        ],
        [[-1, 4]],
      ]),
    ).toEqual({ minX: -1, minY: 2, maxX: 3, maxY: 5 });
    expect(boxOf([])).toBeNull();
  });
});
