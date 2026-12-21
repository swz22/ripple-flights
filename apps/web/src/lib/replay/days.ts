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
