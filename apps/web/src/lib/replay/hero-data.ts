import { buildModel } from "./model";
import type { ReplayDay } from "./types";

type XY = [number, number];

/** An airport the source's delay reached, and when (0 = start of the day, 1 = end). */
export interface ReachedAirport {
  code: string;
  x: number;
  y: number;
  /** When the first delayed plane from the source's chains landed here. */
  t: number;
  /** How many delayed planes from the source's chains landed here. */
  arrivals: number;
}

/** A delayed plane in one of the source's chains. */
export interface CometLeg {
  from: XY;
  control: XY;
  to: XY;
  /** Departure and arrival, as fractions of the day. */
  t0: number;
  t1: number;
  /** Minutes of delay it carried or arrived with, for brightness. */
  weight: number;
}

export interface HeroData {
  source: XY;
  /**
   * When each airport first passed the source's delay on (fractions of the day), in order.
   * The same thing the day's "airports reached" headline counts.
   */
  passedOnAt: number[];
  /** The day's clock range, in minutes from local midnight at the source airport. */
  startMin: number;
  endMin: number;
  airports: ReachedAirport[];
  legs: CometLeg[];
}

/**
 * The featured day boiled down for the home page animations: where the delay started,
 * when it reached each airport, and the biggest delayed flights that carried it.
 */
export function heroData(day: ReplayDay, maxLegs = 260): HeroData {
  const model = buildModel(day);
  const span = model.end - model.start || 1;
  const frac = (minutes: number) => Math.min(1, Math.max(0, (minutes - model.start) / span));
  const source = model.airportPositions[model.sourceIndex];
  if (!source) throw new Error("source airport is off the map");

  const reached = new Map<number, ReachedAirport>();
  for (const leg of model.ripple) {
    if (leg.dest === model.sourceIndex) continue;
    const t = frac(leg.arr);
    const seen = reached.get(leg.dest);
    if (seen) {
      seen.t = Math.min(seen.t, t);
      seen.arrivals++;
    } else {
      reached.set(leg.dest, {
        code: day.airports.code[leg.dest],
        x: leg.to[0],
        y: leg.to[1],
        t,
        arrivals: 1,
      });
    }
  }

  const legs = [...model.ripple]
    .map((leg) => ({ leg, weight: Math.max(leg.carried, leg.arrDelay) }))
    .filter(({ weight }) => weight >= 15)
    .sort((a, b) => b.weight - a.weight)
    .slice(0, maxLegs)
    .map(({ leg, weight }) => ({
      from: leg.from,
      control: leg.control,
      to: leg.to,
      t0: frac(leg.dep),
      t1: frac(leg.arr),
      weight,
    }))
    .sort((a, b) => a.t0 - b.t0);

  const firstPass = new Map<number, number>();
  for (const leg of model.ripple) {
    if (leg.carried <= 0 || leg.origin === model.sourceIndex) continue;
    const t = frac(leg.dep);
    firstPass.set(leg.origin, Math.min(firstPass.get(leg.origin) ?? 1, t));
  }

  return {
    source,
    passedOnAt: [...firstPass.values()].sort((a, b) => a - b),
    startMin: model.start,
    endMin: model.end,
    airports: [...reached.values()].sort((a, b) => a.t - b.t),
    legs,
  };
}
