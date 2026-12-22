/**
 * Live aircraft positions from the adsb.fi open data API.
 *
 * Terms: personal, non-commercial use only, with a credit and link to adsb.fi.
 * Limit: 1 request per second. Ripple stays well under it: one area at a time, at
 * least 1.1 s apart, refreshed at most every 90 s, and only when someone is watching.
 * Any "slow down" (429) or blocked (403) response stops the round at once, so a
 * problem never turns into a burst of retries.
 */

import { COVERAGE, RADIUS_NM } from "./coverage";

export const ADSB_FI_URL = "https://opendata.adsb.fi/api/v3/lat/{lat}/lon/{lon}/dist/{dist}";
export const MIN_SPACING_MS = 1100;
/** Positions older than this when fetched are dropped. */
const MAX_POSITION_AGE_S = 60;

export interface Aircraft {
  hex: string;
  callsign: string | null;
  type: string | null;
  lat: number;
  lon: number;
  altFt: number;
  speedKt: number;
  track: number;
  /** When the position was reported (ms since epoch). */
  at: number;
}

export class RateLimitedError extends Error {}

const num = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);

/** Airborne aircraft with a recent position, from one adsb.fi response. */
export function parseAircraft(payload: unknown): Aircraft[] {
  if (!payload || typeof payload !== "object") return [];
  const { ac, now } = payload as { ac?: unknown; now?: unknown };
  const nowMs = num(now) ?? Date.now();
  if (!Array.isArray(ac)) return [];
  const out: Aircraft[] = [];
  for (const raw of ac) {
    if (!raw || typeof raw !== "object") continue;
    const a = raw as Record<string, unknown>;
    const lat = num(a.lat);
    const lon = num(a.lon);
    const alt = num(a.alt_baro); // "ground" for planes on the ground
    const seen = num(a.seen_pos) ?? 0;
    if (lat === null || lon === null || alt === null || alt < 100 || seen > MAX_POSITION_AGE_S) {
      continue;
    }
    out.push({
      hex: String(a.hex ?? ""),
      callsign: typeof a.flight === "string" && a.flight.trim() ? a.flight.trim() : null,
      type: typeof a.t === "string" ? a.t : null,
      lat,
      lon,
      altFt: alt,
      speedKt: num(a.gs) ?? 0,
      track: num(a.track) ?? 0,
      at: Math.round(nowMs - seen * 1000),
    });
  }
  return out.filter((a) => a.hex);
}

/** One entry per aircraft, keeping the most recent position where areas overlap. */
export function dedupe(lists: Aircraft[][]): Aircraft[] {
  const byHex = new Map<string, Aircraft>();
  for (const list of lists) {
    for (const a of list) {
      const seen = byHex.get(a.hex);
      if (!seen || a.at > seen.at) byHex.set(a.hex, a);
    }
  }
  return [...byHex.values()];
}

/** Airline flights use a three-letter airline code plus a number, e.g. AAL1234. */
export function isAirline(callsign: string | null): boolean {
  return callsign !== null && /^[A-Z]{3}\d/.test(callsign);
}

interface FetchDeps {
  fetchFn?: typeof fetch;
  sleep?: (ms: number) => Promise<void>;
  points?: [number, number][];
}

/** Fetch every coverage area, one at a time, spaced to respect the rate limit. */
export async function fetchAllAircraft({
  fetchFn = fetch,
  sleep = (ms) => new Promise((r) => setTimeout(r, ms)),
  points = COVERAGE,
}: FetchDeps = {}): Promise<{ aircraft: Aircraft[]; areasFailed: number }> {
  const lists: Aircraft[][] = [];
  let failed = 0;
  for (const [i, [lat, lon]] of points.entries()) {
    if (i > 0) await sleep(MIN_SPACING_MS);
    const url = ADSB_FI_URL.replace("{lat}", String(lat))
      .replace("{lon}", String(lon))
      .replace("{dist}", String(RADIUS_NM));
    let res: Response;
    try {
      res = await fetchFn(url, {
        headers: { "User-Agent": "ripple-flights (portfolio project)" },
        signal: AbortSignal.timeout(8000),
      });
    } catch {
      failed++;
      continue;
    }
    if (res.status === 429 || res.status === 403) {
      // Told to slow down, or blocked: stop now rather than make it worse.
      throw new RateLimitedError(`adsb.fi responded ${res.status}`);
    }
    if (!res.ok) {
      failed++;
      continue;
    }
    lists.push(parseAircraft(await res.json()));
  }
  if (failed > points.length / 2)
    throw new Error(`adsb.fi: ${failed} of ${points.length} areas failed`);
  return { aircraft: dedupe(lists), areasFailed: failed };
}

/** Compact, column-per-field form for the browser (about a third of the size). */
export function toColumns(aircraft: Aircraft[], fetchedAt: number) {
  const round = (v: number, d: number) => Math.round(v * 10 ** d) / 10 ** d;
  return {
    hex: aircraft.map((a) => a.hex),
    callsign: aircraft.map((a) => a.callsign),
    type: aircraft.map((a) => a.type),
    lat: aircraft.map((a) => round(a.lat, 4)),
    lon: aircraft.map((a) => round(a.lon, 4)),
    alt: aircraft.map((a) => Math.round(a.altFt / 100) * 100),
    speed: aircraft.map((a) => Math.round(a.speedKt)),
    track: aircraft.map((a) => Math.round(a.track)),
    /** Seconds before `fetchedAt` that each position was reported. */
    age: aircraft.map((a) => Math.max(0, Math.round((fetchedAt - a.at) / 1000))),
  };
}

export type AircraftColumns = ReturnType<typeof toColumns>;
