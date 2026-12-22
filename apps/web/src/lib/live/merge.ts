import type { AircraftColumns } from "./aircraft";

export interface LivePlane {
  hex: string;
  callsign: string | null;
  type: string | null;
  lat: number;
  lon: number;
  altFt: number;
  speedKt: number;
  track: number;
  /** When the position was reported (ms since epoch). */
  reportedAt: number;
}

/** All planes across the streamed areas, one per aircraft, newest position winning. */
export function mergeAreas(
  areas: Iterable<{ fetchedAt: number; columns: AircraftColumns }>,
): LivePlane[] {
  const byHex = new Map<string, LivePlane>();
  for (const { fetchedAt, columns: c } of areas) {
    for (let i = 0; i < c.hex.length; i++) {
      const reportedAt = fetchedAt - c.age[i] * 1000;
      const seen = byHex.get(c.hex[i]);
      if (seen && seen.reportedAt >= reportedAt) continue;
      byHex.set(c.hex[i], {
        hex: c.hex[i],
        callsign: c.callsign[i],
        type: c.type[i],
        lat: c.lat[i],
        lon: c.lon[i],
        altFt: c.alt[i],
        speedKt: c.speed[i],
        track: c.track[i],
        reportedAt,
      });
    }
  }
  return [...byHex.values()];
}
