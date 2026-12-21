/** One replay day, as written by `ripple-pipeline export`. Arrays are parallel columns. */
export interface ReplayDay {
  version: number;
  date: string;
  source_airport: string;
  time_zone: string;
  /** UTC instant of local midnight at the source airport. All times are minutes from here. */
  t0_utc: string;
  summary: {
    flights: number;
    airports: number;
    spread_min: number;
    spread_airports: number;
    spread_flights: number;
    source_departures: number;
    source_late_share: number;
    source_cancel_share: number;
    us_late_share: number;
    us_cancel_share: number;
  };
  airports: {
    code: string[];
    name: string[];
    city: string[];
    region: string[];
    lat: number[];
    lon: number[];
  };
  flights: {
    airline: string[];
    flight_number: string[];
    tail_number: (string | null)[];
    /** Index into `airports`. */
    origin: number[];
    dest: number[];
    sched_dep: number[];
    sched_arr: (number | null)[];
    dep: (number | null)[];
    arr: (number | null)[];
    dep_delay: (number | null)[];
    arr_delay: (number | null)[];
    cancelled: (0 | 1)[];
    diverted: (0 | 1)[];
    /** Index into `flights` of the same plane's previous flight, if it was on this day. */
    prev: (number | null)[];
    inbound_delay: (number | null)[];
    absorbed: (number | null)[];
    carried: (number | null)[];
    new_delay: (number | null)[];
    air_delay: (number | null)[];
    chain_root: (number | null)[];
    chain_position: (number | null)[];
    /** Index into `airports` of where this flight's delay chain started. */
    chain_source: (number | null)[];
  };
}

/** Replay days that have been exported to /public/replay. */
export const REPLAY_DAYS = [
  { date: "2026-06-07", airport: "DFW", title: "Dallas/Fort Worth, June 7, 2026" },
] as const;
