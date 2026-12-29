import days from "./days.json";
import type { ReplayDayInfo } from "./types";

/** Curated replay days, in the order they should be shown. */
export const REPLAY_DAYS = days as ReplayDayInfo[];

export function findReplayDay(date: string): ReplayDayInfo | undefined {
  return REPLAY_DAYS.find((d) => d.date === date);
}

/** Plain-English summary of what caused the delay at the source airport. */
export function causeSentence(day: ReplayDayInfo): string {
  const c = day.summary.source_causes;
  const pct = (share: number) => `${Math.round(share * 100)}%`;
  const weatherAndTraffic = c.weather + c.air_traffic;
  return (
    `At ${day.airport}, airlines blamed ${pct(weatherAndTraffic)} of the delay on weather and ` +
    `air traffic control, ${pct(c.late_aircraft)} on planes arriving late, and ` +
    `${pct(c.airline)} on their own operations.`
  );
}

export interface CauseShare {
  key: "late_aircraft" | "airline" | "weather_traffic";
  label: string;
  /** Share of the three causes together, 0 to 1. */
  share: number;
  /** Whole percent; the three always add up to 100. */
  percent: number;
}

/**
 * The source airport's delay split into three causes, for the "Why it was late" bar.
 * Security delays (well under 1% on every replay day) are left out, and the rest
 * rescaled, so the bar is always full and its labels add up to 100%.
 */
export function causeShares(day: ReplayDayInfo): CauseShare[] {
  const c = day.summary.source_causes;
  const parts = [
    { key: "late_aircraft", label: "Planes arriving late", value: c.late_aircraft },
    { key: "airline", label: "Airline operations", value: c.airline },
    { key: "weather_traffic", label: "Weather and air traffic", value: c.weather + c.air_traffic },
  ] as const;
  const total = parts.reduce((sum, p) => sum + p.value, 0) || 1;
  const shares = parts.map((p) => ({ key: p.key, label: p.label, share: p.value / total }));
  // Largest remainder: round down, then hand the missing points to the biggest fractions.
  const floors = shares.map((s) => Math.floor(s.share * 100));
  const order = shares
    .map((s, i) => ({ i, rest: s.share * 100 - floors[i] }))
    .sort((a, b) => b.rest - a.rest || a.i - b.i);
  let missing = 100 - floors.reduce((a, b) => a + b, 0);
  for (const { i } of order) {
    if (missing <= 0) break;
    floors[i]++;
    missing--;
  }
  return shares.map((s, i) => ({ ...s, percent: floors[i] }));
}
