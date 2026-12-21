import { geoAlbersUsa } from "d3-geo";

/**
 * Albers USA, with Alaska and Hawaii as insets. Uses the same settings as the
 * pre-projected shapes in `us-atlas/states-albers-10m.json`, so both line up.
 */
export const MAP_WIDTH = 975;
export const MAP_HEIGHT = 610;

const albers = geoAlbersUsa()
  .scale(1300)
  .translate([MAP_WIDTH / 2, MAP_HEIGHT / 2]);

/** Map position for a longitude/latitude, or null outside the map (e.g. Puerto Rico). */
export function project(lon: number, lat: number): [number, number] | null {
  return albers([lon, lat]);
}
