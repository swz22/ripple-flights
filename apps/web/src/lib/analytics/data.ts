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
