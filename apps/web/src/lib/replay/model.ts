import { project } from "./projection";
import type { ReplayDay } from "./types";

type Point = [number, number];

export interface ModelFlight {
  index: number;
  origin: number;
  dest: number;
  from: Point;
  to: Point;
  /** Curve control point, so routes bow gently instead of running straight. */
  control: Point;
  dep: number;
  arr: number;
  arrDelay: number;
}

export interface RippleLeg extends ModelFlight {
  carried: number;
  chainPosition: number;
  /** Full route, calculated once so each frame only slices it. */
  curve: Point[];
}

export interface ReplayModel {
  day: ReplayDay;
  sourceIndex: number;
  /** Projected position per airport index, or null if off the map. */
  airportPositions: (Point | null)[];
  /** Flights that flew (not cancelled or diverted) between airports on the map. */
  flights: ModelFlight[];
  /** Flights in chains of delay that started at the source airport. */
  ripple: RippleLeg[];
  /** Average departure delay over the trailing hour, per airport, per time bin. */
  airportDelay: Float32Array[];
  /** Departures counted in each airport's trailing-hour window, per time bin. */
  airportDepartures: Uint16Array[];
  /** Flights by index, for the ones drawn on the map. */
  byIndex: Map<number, ModelFlight>;
  /** The same plane's next flight, by flight index (the reverse of `prev`). */
  next: Map<number, number>;
  /** Flight indexes in each delay chain, in order, keyed by the chain's first flight. */
  chains: Map<number, number[]>;
  start: number;
  end: number;
}

export const BIN_MIN = 10;
/** Alaska and Hawaii are drawn as insets, so routes to them can't be drawn truthfully. */
const INSET_REGIONS = new Set(["AK", "HI"]);
const WINDOW_MIN = 60;

/** Quadratic curve between two points, bending to the left of the direction of travel. */
export function controlPoint(from: Point, to: Point, bend = 0.16): Point {
  const mx = (from[0] + to[0]) / 2;
  const my = (from[1] + to[1]) / 2;
  const dx = to[0] - from[0];
  const dy = to[1] - from[1];
  // Long routes bend less, so coast-to-coast curves don't swing out over the ocean.
  const length = Math.hypot(dx, dy);
  const k = bend * Math.min(1, 220 / Math.max(length, 1));
  return [mx - dy * k, my + dx * k];
}

export const CURVE_STEPS = 24;

export function pointOnCurve(from: Point, control: Point, to: Point, t: number): Point {
  const u = 1 - t;
  return [
    u * u * from[0] + 2 * u * t * control[0] + t * t * to[0],
    u * u * from[1] + 2 * u * t * control[1] + t * t * to[1],
  ];
}

/** Points along the curve from its start up to progress t (0-1). */
export function curvePath(
  from: Point,
  control: Point,
  to: Point,
  t: number,
  steps = CURVE_STEPS,
): Point[] {
  const end = Math.max(0, Math.min(1, t));
  const count = Math.max(2, Math.ceil(steps * end) + 1);
  return Array.from({ length: count }, (_, i) =>
    pointOnCurve(from, control, to, (end * i) / (count - 1)),
  );
}

/** How far along its flight a plane is at `time` (0-1), or null if not in the air. */
export function progress(flight: Pick<ModelFlight, "dep" | "arr">, time: number): number | null {
  if (time < flight.dep || time >= flight.arr || flight.arr <= flight.dep) return null;
  return (time - flight.dep) / (flight.arr - flight.dep);
}

export function buildModel(day: ReplayDay): ReplayModel {
  const f = day.flights;
  const sourceIndex = day.airports.code.indexOf(day.source_airport);
  const airportPositions = day.airports.code.map((_, i) =>
    project(day.airports.lon[i], day.airports.lat[i]),
  );
  const inInset = day.airports.region.map((r) => INSET_REGIONS.has(r));

  const flights: ModelFlight[] = [];
  const byIndex = new Map<number, ModelFlight>();
  for (let i = 0; i < f.origin.length; i++) {
    const from = airportPositions[f.origin[i]];
    const to = airportPositions[f.dest[i]];
    const dep = f.dep[i];
    const arr = f.arr[i];
    if (!from || !to || dep === null || arr === null || f.cancelled[i] || f.diverted[i]) continue;
    if (inInset[f.origin[i]] || inInset[f.dest[i]]) continue;
    const flight: ModelFlight = {
      index: i,
      origin: f.origin[i],
      dest: f.dest[i],
      from,
      to,
      control: controlPoint(from, to),
      dep,
      arr,
      arrDelay: f.arr_delay[i] ?? 0,
    };
    flights.push(flight);
    byIndex.set(i, flight);
  }

  // Chains that started at the source airport and passed delay on at least once.
  const rippleRoots = new Set<number>();
  for (let i = 0; i < f.origin.length; i++) {
    const root = f.chain_root[i];
    if (root !== null && f.chain_source[i] === sourceIndex && (f.carried[i] ?? 0) > 0) {
      rippleRoots.add(root);
    }
  }
  const ripple: RippleLeg[] = [];
  for (let i = 0; i < f.origin.length; i++) {
    const root = f.chain_root[i];
    const flight = byIndex.get(i);
    if (root !== null && rippleRoots.has(root) && flight) {
      ripple.push({
        ...flight,
        carried: f.carried[i] ?? 0,
        chainPosition: f.chain_position[i] ?? 0,
        curve: curvePath(flight.from, flight.control, flight.to, 1, CURVE_STEPS),
      });
    }
  }

  const deps = flights.map((x) => x.dep).sort((a, b) => a - b);
  const arrs = flights.map((x) => x.arr).sort((a, b) => a - b);
  // Most of the day's activity, skipping a few very early or very late outliers.
  const start = Math.floor(deps[Math.floor(deps.length * 0.01)] / 60) * 60;
  const end = Math.ceil(arrs[Math.floor(arrs.length * 0.98)] / 60) * 60;

  const next = new Map<number, number>();
  const chains = new Map<number, number[]>();
  for (let i = 0; i < f.origin.length; i++) {
    const prev = f.prev[i];
    if (prev !== null) next.set(prev, i);
    const root = f.chain_root[i];
    if (root !== null) {
      const legs = chains.get(root) ?? [];
      legs.push(i);
      chains.set(root, legs);
    }
  }
  for (const legs of chains.values()) {
    legs.sort((a, b) => (f.chain_position[a] ?? 0) - (f.chain_position[b] ?? 0));
  }

  const { delay, count } = trailingDepartureDelay(day, start, end);
  return {
    day,
    sourceIndex,
    airportPositions,
    flights,
    ripple,
    airportDelay: delay,
    airportDepartures: count,
    byIndex,
    next,
    chains,
    start,
    end,
  };
}

/** Average departure delay over the trailing hour at each airport, in 10-minute bins. */
export function trailingDepartureDelay(day: ReplayDay, start: number, end: number) {
  const f = day.flights;
  const bins = Math.ceil((end - start) / BIN_MIN) + 1;
  const airports = day.airports.code.length;
  const sums = Array.from({ length: airports }, () => new Float64Array(bins));
  const counts = Array.from({ length: airports }, () => new Uint16Array(bins));

  for (let i = 0; i < f.origin.length; i++) {
    const dep = f.dep[i];
    const delay = f.dep_delay[i];
    if (dep === null || delay === null || f.cancelled[i]) continue;
    // Count this departure in every bin whose trailing window contains it.
    const first = Math.max(0, Math.ceil((dep - start) / BIN_MIN));
    const last = Math.min(bins - 1, Math.floor((dep + WINDOW_MIN - start) / BIN_MIN) - 1);
    for (let b = first; b <= last; b++) {
      sums[f.origin[i]][b] += Math.max(0, delay);
      counts[f.origin[i]][b] += 1;
    }
  }
  const delay = sums.map((s, a) =>
    Float32Array.from(s, (v, b) => (counts[a][b] ? v / counts[a][b] : 0)),
  );
  return { delay, count: counts };
}

export function binAt(model: Pick<ReplayModel, "start">, time: number): number {
  return Math.max(0, Math.floor((time - model.start) / BIN_MIN));
}

/** Running totals of delay passed on by the source airport's chains, up to `time`. */
export function rippleTotals(model: ReplayModel, time: number) {
  let minutes = 0;
  const airports = new Set<number>();
  for (const leg of model.ripple) {
    if (leg.dep <= time && leg.carried > 0 && leg.origin !== model.sourceIndex) {
      minutes += leg.carried;
      airports.add(leg.origin);
    }
  }
  return { minutes, airports: airports.size };
}

/** Airports that received the most delay from the source airport's chains, up to `time`. */
export function topAirportsHit(model: ReplayModel, time: number, limit = 5) {
  const minutes = new Map<number, number>();
  for (const leg of model.ripple) {
    if (leg.dep <= time && leg.carried > 0 && leg.origin !== model.sourceIndex) {
      minutes.set(leg.origin, (minutes.get(leg.origin) ?? 0) + leg.carried);
    }
  }
  return [...minutes.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, limit)
    .map(([index, total]) => ({
      index,
      code: model.day.airports.code[index],
      city: model.day.airports.city[index],
      minutes: total,
    }));
}

/**
 * Where playback should begin: an hour before the source airport's delay really starts
 * spreading (the first 5% of the minutes it passed on), on the half hour. Visitors land
 * just before the story instead of on an empty map at the start of the day.
 */
export function storyStart(model: ReplayModel): number {
  const carrying = model.ripple.filter((leg) => leg.carried > 0).sort((a, b) => a.dep - b.dep);
  const total = carrying.reduce((sum, leg) => sum + leg.carried, 0);
  if (total === 0) return model.start;
  let sum = 0;
  let onset = carrying[0].dep;
  for (const leg of carrying) {
    sum += leg.carried;
    onset = leg.dep;
    if (sum >= total * 0.05) break;
  }
  const lead = Math.floor((onset - 60) / 30) * 30;
  return Math.max(model.start, Math.min(model.end, lead));
}

/**
 * The flight that carried the most of the source airport's delay out of `airport` so far:
 * the "Hit hardest" list opens its chain, giving keyboard users a way into the chains.
 */
export function biggestChainThrough(model: ReplayModel, airport: number, time: number) {
  let best: RippleLeg | null = null;
  for (const leg of model.ripple) {
    if (leg.origin === airport && leg.dep <= time && leg.carried > (best?.carried ?? 0)) {
      best = leg;
    }
  }
  return best?.index ?? null;
}

/** Clock label for minutes from local midnight, e.g. 1035 -> "5:15 PM", 1500 -> "1:00 AM +1". */
export function formatClock(minutes: number): string {
  const dayOffset = Math.floor(minutes / 1440);
  const m = ((Math.floor(minutes) % 1440) + 1440) % 1440;
  const h = Math.floor(m / 60);
  const label = `${h % 12 === 0 ? 12 : h % 12}:${String(m % 60).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`;
  return dayOffset > 0 ? `${label} +${dayOffset}` : dayOffset < 0 ? `${label} −1` : label;
}

/** The flown part of a precomputed curve (from `curvePath(..., 1)`), up to progress t. */
export function sliceCurve(curve: Point[], t: number): Point[] {
  if (t >= 1) return curve;
  const exact = Math.max(0, t) * (curve.length - 1);
  const whole = Math.floor(exact);
  const head = curve.slice(0, whole + 1);
  const a = curve[whole];
  const b = curve[Math.min(whole + 1, curve.length - 1)];
  const frac = exact - whole;
  head.push([a[0] + (b[0] - a[0]) * frac, a[1] + (b[1] - a[1]) * frac]);
  return head;
}

export interface ChainLeg {
  index: number;
  airline: string;
  flightNumber: string;
  origin: string;
  dest: string;
  schedDep: number;
  depDelay: number;
  arrDelay: number;
  inbound: number;
  absorbed: number;
  carried: number;
  newDelay: number;
}

export interface ChainDetail {
  tail: string | null;
  sourceAirport: string | null;
  legs: ChainLeg[];
  /** The plane's next flight after the chain ended, if it flew that day. */
  after: ChainLeg | null;
  totalCarried: number;
}

/**
 * How a chain's first flight created its delay, matching the pipeline's rule for the
 * chain's starting airport: if more delay was picked up in the air or waiting to land
 * than at departure, the delay began on landing at the destination; otherwise it began
 * on leaving the origin.
 */
export function delayOrigin(leg: ChainLeg): { at: "landing" | "departure"; minutes: number } {
  const air = Math.max(0, leg.arrDelay - leg.depDelay);
  return air > leg.newDelay
    ? { at: "landing", minutes: air }
    : { at: "departure", minutes: leg.newDelay };
}

/** The delay chain that a flight belongs to, for the detail panel. */
export function chainDetail(model: ReplayModel, index: number): ChainDetail {
  const { day } = model;
  const f = day.flights;
  const root = f.chain_root[index];
  const indexes = (root !== null && model.chains.get(root)) || [index];
  const leg = (i: number): ChainLeg => ({
    index: i,
    airline: f.airline[i],
    flightNumber: f.flight_number[i],
    origin: day.airports.code[f.origin[i]],
    dest: day.airports.code[f.dest[i]],
    schedDep: f.sched_dep[i],
    depDelay: f.dep_delay[i] ?? 0,
    arrDelay: f.arr_delay[i] ?? 0,
    inbound: f.inbound_delay[i] ?? 0,
    absorbed: f.absorbed[i] ?? 0,
    carried: f.carried[i] ?? 0,
    newDelay: f.new_delay[i] ?? 0,
  });
  const legs = indexes.map(leg);
  const afterIndex = model.next.get(indexes[indexes.length - 1]);
  const source = f.chain_source[indexes[0]];
  return {
    tail: f.tail_number[index],
    sourceAirport: source === null ? null : day.airports.code[source],
    legs,
    after: afterIndex === undefined ? null : leg(afterIndex),
    totalCarried: legs.reduce((sum, l) => sum + l.carried, 0),
  };
}
