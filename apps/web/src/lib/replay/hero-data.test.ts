import { describe, expect, it } from "vitest";
import day from "../../../public/replay/2026-06-07.json";
import { heroData } from "./hero-data";
import type { ReplayDay } from "./types";

describe("heroData", () => {
  const data = heroData(day as unknown as ReplayDay);

  it("lists airports in the order the delay reached them", () => {
    expect(data.airports.length).toBeGreaterThan(100);
    expect(data.airports.every((a, i) => i === 0 || a.t >= data.airports[i - 1].t)).toBe(true);
    expect(data.airports.every((a) => a.t >= 0 && a.t <= 1 && a.arrivals >= 1)).toBe(true);
  });

  it("counts airports passing delay on the same way the day's headline does", () => {
    const summary = (day as unknown as ReplayDay).summary;
    // Chains that run past midnight can add an airport after the replay window ends.
    expect(data.passedOnAt.length).toBeLessThanOrEqual(summary.spread_airports);
    expect(data.passedOnAt.length).toBeGreaterThan(summary.spread_airports - 5);
  });

  it("names each airport and gives the day's clock range", () => {
    expect(data.airports.every((a) => /^[A-Z0-9]{3}$/.test(a.code))).toBe(true);
    expect(data.endMin).toBeGreaterThan(data.startMin);
  });

  it("keeps the biggest delayed flights, in departure order", () => {
    expect(data.legs.length).toBeLessThanOrEqual(260);
    expect(data.legs.every((l) => l.t1 >= l.t0 && l.weight >= 15)).toBe(true);
    expect(data.legs.every((l, i) => i === 0 || l.t0 >= data.legs[i - 1].t0)).toBe(true);
  });
});
