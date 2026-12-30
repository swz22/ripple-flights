import { describe, expect, it } from "vitest";
import { delayColor } from "./colors";
import {
  biggestChainThrough,
  binAt,
  buildModel,
  chainDetail,
  controlPoint,
  curvePath,
  delayOrigin,
  formatClock,
  pointOnCurve,
  progress,
  rippleTotals,
  sliceCurve,
  storyStart,
  topAirportsHit,
} from "./model";
import type { ReplayDay } from "./types";

/** DFW (source) -> DEN -> ORD chain carrying delay, plus one on-time ATL flight. */
function tinyDay(): ReplayDay {
  return {
    version: 1,
    date: "2026-06-07",
    source_airport: "DFW",
    time_zone: "America/Chicago",
    t0_utc: "2026-06-07T05:00:00+00:00",
    summary: {
      flights: 4,
      airports: 4,
      spread_min: 0,
      spread_airports: 0,
      spread_flights: 0,
      source_departures: 1,
      source_late_share: 1,
      source_cancel_share: 0,
      us_late_share: 0.5,
      us_cancel_share: 0,
      source_causes: { airline: 0, weather: 1, air_traffic: 0, late_aircraft: 0, security: 0 },
    },
    airports: {
      code: ["ATL", "DEN", "DFW", "ORD"],
      name: ["Atlanta", "Denver", "Dallas", "Chicago"],
      city: ["Atlanta", "Denver", "Dallas", "Chicago"],
      region: ["GA", "CO", "TX", "IL"],
      lat: [33.64, 39.86, 32.9, 41.98],
      lon: [-84.43, -104.67, -97.04, -87.9],
    },
    flights: {
      airline: ["AA", "AA", "DL", "AA"],
      flight_number: ["1", "2", "3", "4"],
      tail_number: ["N1", "N1", "N3", "N4"],
      origin: [2, 1, 0, 2],
      dest: [1, 3, 3, 3],
      sched_dep: [600, 780, 610, 620],
      sched_arr: [730, 930, 700, 760],
      dep: [690, 840, 610, null],
      arr: [810, 980, 700, null],
      dep_delay: [90, 60, 0, null],
      arr_delay: [80, 50, 0, null],
      cancelled: [0, 0, 0, 1],
      diverted: [0, 0, 0, 0],
      prev: [null, 0, null, null],
      inbound_delay: [0, 80, 0, null],
      absorbed: [0, 20, 0, null],
      carried: [0, 60, 0, null],
      new_delay: [90, 0, 0, null],
      air_delay: [0, 0, 0, null],
      chain_root: [0, 0, 2, null],
      chain_position: [0, 1, 0, null],
      chain_source: [2, 2, 0, null],
    },
  };
}

describe("curves", () => {
  it("starts and ends at the airports", () => {
    const from: [number, number] = [0, 0];
    const to: [number, number] = [100, 0];
    const c = controlPoint(from, to);
    expect(pointOnCurve(from, c, to, 0)).toEqual(from);
    expect(pointOnCurve(from, c, to, 1)).toEqual(to);
    expect(c[1]).not.toBe(0); // bows away from the straight line
  });

  it("draws only the flown part of the route", () => {
    const path = curvePath([0, 0], [50, 20], [100, 0], 0.5);
    expect(path[0]).toEqual([0, 0]);
    expect(path.at(-1)).toEqual(pointOnCurve([0, 0], [50, 20], [100, 0], 0.5));
  });
});

describe("sliceCurve", () => {
  it("cuts a precomputed curve at the plane's position", () => {
    const curve: [number, number][] = [
      [0, 0],
      [10, 0],
      [20, 0],
    ];
    expect(sliceCurve(curve, 1)).toBe(curve);
    expect(sliceCurve(curve, 0.75)).toEqual([
      [0, 0],
      [10, 0],
      [15, 0],
    ]);
  });
});

describe("progress", () => {
  it("is null before departure and after arrival", () => {
    expect(progress({ dep: 100, arr: 200 }, 50)).toBeNull();
    expect(progress({ dep: 100, arr: 200 }, 200)).toBeNull();
    expect(progress({ dep: 100, arr: 200 }, 150)).toBe(0.5);
  });
});

describe("buildModel", () => {
  const model = buildModel(tinyDay());

  it("drops cancelled flights", () => {
    expect(model.flights.map((f) => f.index)).toEqual([0, 1, 2]);
  });

  it("leaves out routes to Alaska and Hawaii, which are drawn as insets", () => {
    const day = tinyDay();
    day.airports.region[1] = "HI"; // pretend DEN is in Hawaii
    expect(buildModel(day).flights.map((f) => f.index)).toEqual([2]);
  });

  it("keeps whole chains that passed delay on from the source", () => {
    expect(model.ripple.map((l) => l.index)).toEqual([0, 1]);
  });

  it("averages departure delay over the trailing hour", () => {
    const dfw = 2;
    // DFW's late departure at 11:30 counts until 12:30, then drops out.
    expect(model.airportDelay[dfw][binAt(model, 700)]).toBe(90);
    expect(model.airportDepartures[dfw][binAt(model, 760)]).toBe(0);
  });

  it("ranks the airports that received the most delay so far", () => {
    expect(topAirportsHit(model, 700)).toEqual([]);
    expect(topAirportsHit(model, 850)).toEqual([
      { index: 1, code: "DEN", city: "Denver", minutes: 60 },
    ]);
  });

  it("starts the story an hour before the delay starts spreading, on the half hour", () => {
    // The tiny day's only carrying flight is DFW -> DEN, passing on 60 min.
    const carrying = model.ripple.filter((l) => l.carried > 0);
    const onset = Math.min(...carrying.map((l) => l.dep));
    expect(storyStart(model)).toBe(Math.max(model.start, Math.floor((onset - 60) / 30) * 30));
    expect(storyStart(model)).toBeLessThan(onset);
    // No delay passed on: start at the beginning of the day.
    expect(storyStart({ ...model, ripple: [] })).toBe(model.start);
  });

  it("finds the biggest chain through an airport, once it has happened", () => {
    const den = 1;
    expect(biggestChainThrough(model, den, 700)).toBeNull();
    expect(biggestChainThrough(model, den, 850)).toBe(1);
    expect(biggestChainThrough(model, 0, 850)).toBeNull(); // ATL: nothing passed on
  });

  it("totals delay passed on, as it happens", () => {
    expect(rippleTotals(model, 700)).toEqual({ minutes: 0, airports: 0 });
    expect(rippleTotals(model, 850)).toEqual({ minutes: 60, airports: 1 });
  });
});

describe("chainDetail", () => {
  const model = buildModel(tinyDay());

  it("returns the whole chain from any of its flights", () => {
    const detail = chainDetail(model, 1);
    expect(detail.legs.map((l) => `${l.origin}-${l.dest}`)).toEqual(["DFW-DEN", "DEN-ORD"]);
    expect(detail.sourceAirport).toBe("DFW");
    expect(detail.totalCarried).toBe(60);
    expect(detail.legs[1]).toMatchObject({ inbound: 80, absorbed: 20, carried: 60 });
  });

  it("returns just the flight when it isn't part of a chain", () => {
    expect(chainDetail(model, 3).legs.map((l) => l.index)).toEqual([3]);
  });
});

describe("formatClock", () => {
  it("labels times relative to local midnight", () => {
    expect(formatClock(0)).toBe("12:00 AM");
    expect(formatClock(1035)).toBe("5:15 PM");
    expect(formatClock(1500)).toBe("1:00 AM +1");
  });
});

describe("delayColor", () => {
  it("runs from calm to red as delay grows", () => {
    expect(delayColor(0)).toEqual([148, 178, 230, 255]);
    expect(delayColor(15)).toEqual([251, 191, 36, 255]);
    expect(delayColor(500, 100)).toEqual([190, 24, 93, 100]);
  });
});

describe("delayOrigin", () => {
  const leg = { depDelay: 0, arrDelay: 32, newDelay: 0 } as Parameters<typeof delayOrigin>[0];

  it("says the delay began on landing when most of it was picked up in the air", () => {
    // Left on time, landed 32 min late: the delay was born at the destination.
    expect(delayOrigin(leg)).toEqual({ at: "landing", minutes: 32 });
  });

  it("says the delay began on departure when that's where most of it came from", () => {
    expect(delayOrigin({ ...leg, depDelay: 40, arrDelay: 45, newDelay: 40 })).toEqual({
      at: "departure",
      minutes: 40,
    });
  });
});
