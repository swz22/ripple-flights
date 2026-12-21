import { describe, expect, it } from "vitest";
import { AIRPORTS, airportCity, hourLabel, loadAirport, periodLabel } from "./data";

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
