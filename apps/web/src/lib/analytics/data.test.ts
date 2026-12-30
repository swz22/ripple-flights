import { describe, expect, it } from "vitest";
import {
  AIRPORT_PLACES,
  AIRPORTS,
  airportCity,
  hourLabel,
  loadAirport,
  ordinal,
  periodLabel,
  spreadRank,
} from "./data";

describe("analytics data", () => {
  it("lists 50 airports with national figures", () => {
    expect(AIRPORTS.airports).toHaveLength(50);
    expect(AIRPORTS.national.late_share).toBeGreaterThan(0);
  });

  it("loads one airport and refuses unknown codes", async () => {
    expect((await loadAirport("DFW"))?.code).toBe("DFW");
    expect(await loadAirport("XYZ")).toBeNull();
  });

  it("formats labels", () => {
    expect(periodLabel({ from: "2026-01-01", to: "2026-10-31" })).toBe("Jan–Oct 2026");
    expect(hourLabel(0)).toBe("12 AM");
    expect(hourLabel(17)).toBe("5 PM");
    expect(airportCity("BFL")).toBe("Bakersfield");
    expect(airportCity("ZZZ")).toBe("ZZZ");
  });
});

describe("airport places", () => {
  it("has a position and time zone for every busy airport", () => {
    for (const { code } of AIRPORTS.airports) {
      const [, lat, lon, tz] = AIRPORT_PLACES[code];
      expect(Number.isFinite(lat) && Number.isFinite(lon)).toBe(true);
      expect(tz).toMatch(/^(America|Pacific)\//);
    }
  });

  it("ranks airports by delay passed on", async () => {
    const ranks = await Promise.all(AIRPORTS.airports.map((a) => spreadRank(a.code)));
    expect([...ranks].sort((a, b) => (a ?? 0) - (b ?? 0))).toEqual(
      Array.from({ length: 50 }, (_, i) => i + 1),
    );
    expect(await spreadRank("ZZZ")).toBeNull();
  });

  it("writes ordinals", () => {
    expect([1, 2, 3, 4, 11, 12, 13, 21, 22, 50].map(ordinal)).toEqual([
      "1st",
      "2nd",
      "3rd",
      "4th",
      "11th",
      "12th",
      "13th",
      "21st",
      "22nd",
      "50th",
    ]);
  });
});
