import { describe, expect, it, vi } from "vitest";
import replayDay from "../../../public/replay/2026-06-07.json";
import {
  type Aircraft,
  dedupe,
  fetchAllAircraft,
  isAirline,
  MIN_SPACING_MS,
  parseAircraft,
  RateLimitedError,
  toColumns,
} from "./aircraft";
import { COVERAGE, distanceNm, RADIUS_NM } from "./coverage";

const NOW = 1_797_959_164_000;
const plane = (over: Record<string, unknown> = {}) => ({
  hex: "a4d9a7",
  flight: "AAL123  ",
  t: "B738",
  alt_baro: 12200,
  gs: 282.2,
  track: 2.23,
  lat: 32.8184,
  lon: -97.1666,
  seen_pos: 2,
  ...over,
});

describe("coverage", () => {
  it("covers every continental US airport in the flight data", () => {
    const a = replayDay.airports;
    const missing = a.code.filter((_, i) => {
      const lat = a.lat[i];
      const lon = a.lon[i];
      const continental = lat >= 24 && lat <= 50 && lon >= -125 && lon <= -66;
      return continental && !COVERAGE.some((c) => distanceNm(c, [lat, lon]) <= RADIUS_NM);
    });
    expect(missing).toEqual([]);
  });
});

describe("parseAircraft", () => {
  it("keeps airborne aircraft with recent positions", () => {
    const [a] = parseAircraft({ now: NOW, ac: [plane()] });
    expect(a).toMatchObject({ hex: "a4d9a7", callsign: "AAL123", altFt: 12200, at: NOW - 2000 });
  });

  it("drops planes on the ground, without positions, or with stale positions", () => {
    const out = parseAircraft({
      now: NOW,
      ac: [
        plane({ hex: "1", alt_baro: "ground" }),
        plane({ hex: "2", lat: undefined }),
        plane({ hex: "3", seen_pos: 300 }),
        plane({ hex: "4" }),
      ],
    });
    expect(out.map((a) => a.hex)).toEqual(["4"]);
  });

  it("returns nothing for an unexpected response", () => {
    expect(parseAircraft({ msg: "error" })).toEqual([]);
    expect(parseAircraft(null)).toEqual([]);
  });
});

describe("dedupe", () => {
  it("keeps the newest position where areas overlap", () => {
    const older = { hex: "x", at: 1 } as Aircraft;
    const newer = { hex: "x", at: 2 } as Aircraft;
    expect(dedupe([[older], [newer]])).toEqual([newer]);
  });
});

describe("isAirline", () => {
  it("recognises airline call signs", () => {
    expect(isAirline("AAL123")).toBe(true);
    expect(isAirline("N12345")).toBe(false);
    expect(isAirline(null)).toBe(false);
  });
});

describe("fetchAllAircraft", () => {
  const ok = (body: unknown) => new Response(JSON.stringify(body), { status: 200 });

  it("fetches areas one at a time with spacing between them", async () => {
    const sleep = vi.fn(async () => {});
    const fetchFn = vi.fn(async () => ok({ now: NOW, ac: [plane()] }));
    const out = await fetchAllAircraft({
      fetchFn,
      sleep,
      points: [
        [1, 2],
        [3, 4],
        [5, 6],
      ],
    });
    expect(fetchFn).toHaveBeenCalledTimes(3);
    expect(sleep).toHaveBeenCalledTimes(2);
    expect(sleep).toHaveBeenCalledWith(MIN_SPACING_MS);
    expect(out.aircraft).toHaveLength(1); // the same plane in all three areas
  });

  it("stops immediately when told to slow down", async () => {
    const fetchFn = vi
      .fn()
      .mockResolvedValueOnce(ok({ ac: [] }))
      .mockResolvedValueOnce(new Response("", { status: 429 }));
    await expect(
      fetchAllAircraft({
        fetchFn,
        sleep: async () => {},
        points: [
          [1, 2],
          [3, 4],
          [5, 6],
        ],
      }),
    ).rejects.toBeInstanceOf(RateLimitedError);
    expect(fetchFn).toHaveBeenCalledTimes(2);
  });

  it("tolerates a few failed areas but not most of them", async () => {
    const flaky = vi
      .fn()
      .mockResolvedValueOnce(new Response("", { status: 500 }))
      .mockImplementation(async () => ok({ ac: [] })); // a fresh response each call
    await expect(
      fetchAllAircraft({
        fetchFn: flaky,
        sleep: async () => {},
        points: [
          [1, 2],
          [3, 4],
          [5, 6],
        ],
      }),
    ).resolves.toMatchObject({ areasFailed: 1 });
    const down = vi.fn(async () => new Response("", { status: 500 }));
    await expect(
      fetchAllAircraft({
        fetchFn: down,
        sleep: async () => {},
        points: [
          [1, 2],
          [3, 4],
        ],
      }),
    ).rejects.toThrow("2 of 2 areas failed");
  });
});

describe("toColumns", () => {
  it("rounds and stores position ages in seconds", () => {
    const [a] = parseAircraft({ now: NOW, ac: [plane()] });
    const cols = toColumns([a], NOW + 3000);
    expect(cols.age).toEqual([5]);
    expect(cols.alt).toEqual([12200]);
    expect(cols.lat).toEqual([32.8184]);
  });
});
