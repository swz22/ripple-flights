import { describe, expect, it } from "vitest";
import { parseAirportEvents, readableReason } from "./faa";
// Trimmed from a real FAA response (December 22, 2026): one ground delay program and
// one airport that only had a closure notice.
import sample from "./faa-sample.json";

describe("parseAirportEvents", () => {
  it("reads a real ground delay program", () => {
    const events = parseAirportEvents(sample);
    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({ kind: "ground_delay", avgDelayMin: 31, maxDelayMin: 109 });
    expect(events[0].endsAt).toMatch(/Z$/);
  });

  it("ignores closure notices", () => {
    const events = parseAirportEvents(sample);
    expect(events.every((e) => e.kind !== ("closure" as never))).toBe(true);
  });

  it("lists the most severe kind first and splits airports with several events", () => {
    const events = parseAirportEvents([
      { airportId: "ORD", latitude: 41.98, longitude: -87.9, departureDelay: { reason: "volume" } },
      {
        airportId: "DFW",
        latitude: "32.9",
        longitude: "-97.04",
        groundStop: { impactingCondition: "thunderstorms", endTime: "2026-12-22T22:00:00Z" },
        arrivalDelay: { avgDelay: "45" },
      },
    ]);
    expect(events.map((e) => `${e.code}:${e.kind}`)).toEqual([
      "DFW:ground_stop",
      "ORD:departure_delay",
      "DFW:arrival_delay",
    ]);
    expect(events[0].reason).toBe("thunderstorms");
    expect(events[2].avgDelayMin).toBe(45);
  });

  it("skips malformed entries instead of failing", () => {
    const events = parseAirportEvents([
      null,
      "nonsense",
      { airportId: "XYZ", groundStop: {} }, // no coordinates
      { airportId: "ATL", latitude: 33.6, longitude: -84.4, groundStop: { endTime: "not a date" } },
    ]);
    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({ code: "ATL", endsAt: null, reason: null });
  });

  it("rejects a response that isn't a list", () => {
    expect(() => parseAirportEvents({ error: "down" })).toThrow();
  });
});

describe("readableReason", () => {
  it("turns FAA codes into plain English", () => {
    expect(readableReason("vol:multi-taxi")).toBe("heavy traffic");
    expect(readableReason("wx:thunderstorms")).toBe("thunderstorms");
    expect(readableReason("Low Ceilings")).toBe("low ceilings");
    expect(readableReason("volume")).toBe("heavy traffic");
  });

  it("explains traffic management programs", () => {
    expect(readableReason("TM Initiatives:MIT:VOL")).toBe(
      "heavy traffic, with extra spacing between flights",
    );
    expect(readableReason("tm initiatives esp vol")).toBe(
      "heavy traffic, with extra spacing between flights",
    );
    expect(readableReason("TM Initiatives:MIT:WX")).toBe(
      "weather, with extra spacing between flights",
    );
    expect(readableReason("TM Initiatives")).toBe("traffic management");
  });

  it("hides reasons that say nothing", () => {
    expect(readableReason("other")).toBeNull();
    expect(readableReason(null)).toBeNull();
    expect(readableReason("  ")).toBeNull();
  });
});
