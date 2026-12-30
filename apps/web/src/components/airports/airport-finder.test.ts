import { describe, expect, it } from "vitest";
import { type FinderAirport, matchesAirport } from "./airport-finder";

const sea: FinderAirport = {
  code: "SEA",
  city: "Seattle",
  name: "Seattle–Tacoma International Airport",
  lateShare: 0.2,
  departures: 100,
};

describe("matchesAirport", () => {
  it("finds an airport by code, city or name, ignoring case", () => {
    expect(matchesAirport(sea, "sea")).toBe(true);
    expect(matchesAirport(sea, "seattle")).toBe(true);
    expect(matchesAirport(sea, "TACOMA")).toBe(true);
    expect(matchesAirport(sea, "  ")).toBe(true);
    expect(matchesAirport(sea, "Denver")).toBe(false);
  });

  it("ignores accents", () => {
    expect(matchesAirport({ ...sea, city: "San José" }, "san jose")).toBe(true);
  });
});
