import { describe, expect, it } from "vitest";
import type { AircraftColumns } from "./aircraft";
import { mergeAreas } from "./merge";

const cols = (hex: string[], lat: number[], age: number[]): AircraftColumns => ({
  hex,
  callsign: hex.map((h) => `AAL${h}`),
  type: hex.map(() => "B738"),
  lat,
  lon: hex.map(() => -97),
  alt: hex.map(() => 30000),
  speed: hex.map(() => 450),
  track: hex.map(() => 90),
  age,
});

describe("mergeAreas", () => {
  it("combines areas and keeps the newest position for planes in two areas", () => {
    const planes = mergeAreas([
      { fetchedAt: 10_000, columns: cols(["1", "2"], [30, 31], [5, 5]) },
      { fetchedAt: 12_000, columns: cols(["2", "3"], [32, 33], [1, 1]) },
    ]);
    expect(planes.map((p) => p.hex).sort()).toEqual(["1", "2", "3"]);
    const two = planes.find((p) => p.hex === "2");
    expect(two?.lat).toBe(32);
    expect(two?.reportedAt).toBe(11_000);
  });
});
