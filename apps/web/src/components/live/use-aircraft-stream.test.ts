import { describe, expect, it } from "vitest";
import { type AircraftStream, lastUpdate, pruneStale } from "./use-aircraft-stream";

const area = (fetchedAt: number) => ({ fetchedAt, columns: {} as never });
const MIN = 60_000;

describe("pruneStale", () => {
  it("drops areas older than five minutes and keeps fresh ones", () => {
    const s: AircraftStream = {
      areas: new Map([
        [1, area(0)],
        [2, area(4 * MIN)],
      ]),
      status: "live",
    };
    const out = pruneStale(s, 6 * MIN);
    expect([...out.areas.keys()]).toEqual([2]);
    expect(out.status).toBe("live");
  });

  it("turns a live stream into paused once every area has gone stale", () => {
    const s: AircraftStream = { areas: new Map([[1, area(0)]]), status: "live" };
    expect(pruneStale(s, 6 * MIN)).toEqual({ areas: new Map(), status: "paused" });
  });

  it("returns the same state when nothing is stale", () => {
    const s: AircraftStream = { areas: new Map([[1, area(0)]]), status: "live" };
    expect(pruneStale(s, MIN)).toBe(s);
  });
});

describe("lastUpdate", () => {
  it("is the newest area's time, or null when there are none", () => {
    expect(
      lastUpdate(
        new Map([
          [1, area(5)],
          [2, area(9)],
        ]),
      ),
    ).toBe(9);
    expect(lastUpdate(new Map())).toBeNull();
  });
});
