/**
 * Centres of the areas fetched from adsb.fi, each with the maximum 250 nautical mile
 * radius. Picked greedily so that every continental US airport in the BTS data is
 * covered by at least one circle (with a 3% margin): 21 requests per refresh.
 */
export const RADIUS_NM = 250;

export const COVERAGE: [lat: number, lon: number][] = [
  [47.5, -98.0],
  [45.5, -118.0],
  [45.0, -124.5],
  [43.5, -112.0],
  [43.5, -88.0],
  [43.0, -70.0],
  [42.0, -107.5],
  [40.5, -121.0],
  [39.5, -78.0],
  [39.0, -96.5],
  [36.5, -118.5],
  [36.5, -86.5],
  [34.0, -115.0],
  [33.5, -106.0],
  [33.0, -108.0],
  [33.0, -84.5],
  [32.5, -96.0],
  [31.0, -79.0],
  [28.5, -91.5],
  [27.5, -95.0],
  [25.5, -82.5],
];

/** Great-circle distance in nautical miles. */
export function distanceNm(a: [number, number], b: [number, number]): number {
  const rad = Math.PI / 180;
  const dLat = (b[0] - a[0]) * rad;
  const dLon = (b[1] - a[1]) * rad;
  const h =
    Math.sin(dLat / 2) ** 2 + Math.cos(a[0] * rad) * Math.cos(b[0] * rad) * Math.sin(dLon / 2) ** 2;
  return 2 * 3440.065 * Math.asin(Math.sqrt(h));
}
