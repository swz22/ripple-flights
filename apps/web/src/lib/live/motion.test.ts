import { describe, expect, it } from "vitest";
import { deadReckon, MAX_EXTRAPOLATE_S, screenAngle } from "./motion";

describe("deadReckon", () => {
  it("moves a northbound plane one nautical mile north in 7.2 s at 500 kt", () => {
    const [lat, lon] = deadReckon(40, -100, 500, 0, 7.2);
    expect(lat).toBeCloseTo(40 + 1 / 60, 6);
    expect(lon).toBeCloseTo(-100, 9);
  });

  it("moves east along the parallel", () => {
    const [lat, lon] = deadReckon(0, 0, 600, 90, 180); // 30 nm at the equator = half a degree
    expect(lat).toBeCloseTo(0, 9);
    expect(lon).toBeCloseTo(0.5, 6);
  });

  it("stops extrapolating after the time limit", () => {
    expect(deadReckon(40, -100, 500, 0, 10_000)).toEqual(
      deadReckon(40, -100, 500, 0, MAX_EXTRAPOLATE_S),
    );
  });
});

describe("screenAngle", () => {
  it("points up for a northbound plane in the middle of the map, and left for westbound", () => {
    expect(Math.abs(screenAngle(39, -96, 0) ?? 99)).toBeLessThan(2);
    expect(screenAngle(39, -96, 270)).toBeCloseTo(90, -1);
  });

  it("follows the map's tilted meridians near the edges", () => {
    // On Albers USA, "north" leans right in the west and left in the east.
    expect(screenAngle(47, -122, 0)).toBeLessThan(-5);
    expect(screenAngle(42, -71, 0)).toBeGreaterThan(5);
  });

  it("returns null off the map", () => {
    expect(screenAngle(10, -40, 0)).toBeNull();
  });
});
