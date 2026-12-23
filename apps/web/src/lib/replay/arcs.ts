import { geoPath } from "d3-geo";
import { feature, mesh } from "topojson-client";
import type { GeometryCollection, Topology } from "topojson-specification";
import statesTopology from "us-atlas/states-albers-10m.json";
import { delayColor } from "./colors";
import { buildModel } from "./model";
import type { ReplayDay } from "./types";

const topology = statesTopology as unknown as Topology<{
  states: GeometryCollection;
  nation: GeometryCollection;
}>;
// The shapes are already projected; one decimal place is invisible at screen size and
// keeps the paths small enough to inline in a page.
const path = geoPath().digits(1);
export const US_OUTLINE = path(feature(topology, topology.objects.nation)) ?? "";
export const US_BORDERS = path(mesh(topology, topology.objects.states, (a, b) => a !== b)) ?? "";

export interface Arc {
  d: string;
  color: string;
  /** When the plane left, as a fraction of the replay day (0 = start, 1 = end). */
  at: number;
}

/**
 * The day's delay chains from the source airport as curved SVG paths. Small chains
 * (under `minCarried` minutes passed on) are left out so the big ones read clearly.
 */
export function rippleArcs(day: ReplayDay, minCarried = 20) {
  const model = buildModel(day);
  const span = model.end - model.start || 1;
  const arcs: Arc[] = model.ripple
    .filter((leg) => leg.chainPosition === 0 || leg.carried >= minCarried)
    .sort((a, b) => a.dep - b.dep)
    .map((leg) => {
      const [r, g, b] = delayColor(Math.max(leg.arrDelay, leg.carried));
      const f = (n: number) => n.toFixed(1);
      return {
        d: `M${f(leg.from[0])},${f(leg.from[1])}Q${f(leg.control[0])},${f(leg.control[1])} ${f(leg.to[0])},${f(leg.to[1])}`,
        color: `rgb(${r},${g},${b})`,
        at: Math.min(1, Math.max(0, (leg.dep - model.start) / span)),
      };
    });
  return { arcs, source: model.airportPositions[model.sourceIndex] };
}
