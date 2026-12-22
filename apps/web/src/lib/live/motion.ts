import { project } from "@/lib/replay/projection";

/** Furthest ahead we extrapolate a position before treating it as too old to trust. */
export const MAX_EXTRAPOLATE_S = 180;

/**
 * Where a plane is now, assuming it kept its speed and heading since its last report.
 * Uses a flat-earth step, which is accurate to well under a pixel over a few minutes.
 */
export function deadReckon(
  lat: number,
  lon: number,
  speedKt: number,
  trackDeg: number,
  seconds: number,
): [lat: number, lon: number] {
  const t = Math.max(0, Math.min(seconds, MAX_EXTRAPOLATE_S));
  const nm = (speedKt * t) / 3600;
  const rad = (trackDeg * Math.PI) / 180;
  const dLat = (nm * Math.cos(rad)) / 60;
  const dLon = (nm * Math.sin(rad)) / (60 * Math.cos((lat * Math.PI) / 180));
  return [lat + dLat, lon + dLon];
}

/**
 * Screen angle (degrees, counter-clockwise from "up") for an icon pointing along the
 * plane's track. Measured on the projected map, so it stays right where the map's
 * meridians lean (the Albers projection tilts them away from vertical at the edges).
 */
export function screenAngle(lat: number, lon: number, trackDeg: number): number | null {
  const here = project(lon, lat);
  const [aheadLat, aheadLon] = deadReckon(lat, lon, 600, trackDeg, 60);
  const ahead = project(aheadLon, aheadLat);
  if (!here || !ahead) return null;
  const dx = ahead[0] - here[0];
  const dy = ahead[1] - here[1]; // screen y grows downward
  return (Math.atan2(dx, -dy) * -180) / Math.PI;
}
