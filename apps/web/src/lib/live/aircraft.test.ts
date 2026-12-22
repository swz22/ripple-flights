import { describe, expect, it, vi } from "vitest";
import replayDay from "../../../public/replay/2026-06-07.json";
import {
  type Aircraft,
  dedupe,
  fetchArea,
  isAirline,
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

describe("fetchArea", () => {
  const respond = (status: number, body: unknown = {}) =>
    vi.fn(async () => new Response(JSON.stringify(body), { status }));

  it("asks for a 250 nm circle and parses the aircraft", async () => {
    const fetchFn = respond(200, { now: NOW, ac: [plane()] });
    const out = await fetchArea([39.5, -78], fetchFn);
    expect(out).toHaveLength(1);
    expect(String((fetchFn.mock.calls[0] as unknown[])[0])).toContain(
      "/v3/lat/39.5/lon/-78/dist/250",
    );
  });

  it("signals a rate limit or block distinctly from other failures", async () => {
    await expect(fetchArea([1, 2], respond(429))).rejects.toBeInstanceOf(RateLimitedError);
    await expect(fetchArea([1, 2], respond(403))).rejects.toBeInstanceOf(RateLimitedError);
    const other = fetchArea([1, 2], respond(500));
    await expect(other).rejects.toThrow("500");
    await expect(other).rejects.not.toBeInstanceOf(RateLimitedError);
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
