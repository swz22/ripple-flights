import { project } from "./projection";
import type { ReplayDay } from "./types";

export interface MapAirport {
  index: number;
  code: string;
  name: string;
  position: [number, number];
  departures: number;
}

/** Airports that fit on the map, with how many departures each had that day. */
export function mapAirports(day: ReplayDay): MapAirport[] {
  const departures = new Array<number>(day.airports.code.length).fill(0);
  for (const origin of day.flights.origin) departures[origin]++;

  const result: MapAirport[] = [];
  day.airports.code.forEach((code, index) => {
    const position = project(day.airports.lon[index], day.airports.lat[index]);
    if (position) {
      result.push({
        index,
        code,
        name: day.airports.name[index],
        position,
        departures: departures[index],
      });
    }
  });
  return result;
}
