import places from "@/data/airport-places.json";
import index from "@/data/airports.json";
import type { AirportIndex, AirportSummary } from "./types";

export const AIRPORTS = index as AirportIndex;

/** City, position and time zone for every airport in the flight data. */
export const AIRPORT_PLACES = places as unknown as Record<
  string,
  [city: string, lat: number, lon: number, tz: string]
>;

export function airportCity(code: string): string {
  return AIRPORT_PLACES[code]?.[0] ?? code;
}

export async function loadAirport(code: string): Promise<AirportSummary | null> {
  if (!AIRPORTS.airports.some((a) => a.code === code)) return null;
  const mod = await import(`@/data/airports/${code}.json`);
  return mod.default as AirportSummary;
}

/**
 * Where an airport ranks among the 50 for delay passed on to other airports (1 = most),
 * for context on its "delay passed on" figure.
 */
export async function spreadRank(code: string): Promise<number | null> {
  const all = await Promise.all(AIRPORTS.airports.map((a) => loadAirport(a.code)));
  const order = all
    .filter((a): a is AirportSummary => a !== null)
    .sort((a, b) => b.spread.minutes - a.spread.minutes || a.code.localeCompare(b.code))
    .map((a) => a.code);
  const i = order.indexOf(code);
  return i < 0 ? null : i + 1;
}

/** "1st", "2nd", "3rd", "4th", … */
export function ordinal(n: number): string {
  const tens = n % 100;
  if (tens >= 11 && tens <= 13) return `${n}th`;
  return `${n}${["th", "st", "nd", "rd"][n % 10] ?? "th"}`;
}

/** "Jan–Oct 2026" */
export function periodLabel(period: { from: string; to: string }): string {
  const fmt = (iso: string, opts: Intl.DateTimeFormatOptions) =>
    new Date(`${iso}T12:00:00Z`).toLocaleDateString("en-US", { timeZone: "UTC", ...opts });
  return `${fmt(period.from, { month: "short" })}–${fmt(period.to, { month: "short", year: "numeric" })}`;
}

export function hourLabel(hour: number): string {
  const h = hour % 12 === 0 ? 12 : hour % 12;
  return `${h} ${hour < 12 ? "AM" : "PM"}`;
}
