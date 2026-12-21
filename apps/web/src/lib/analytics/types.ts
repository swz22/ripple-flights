export type Cause = "late_aircraft" | "airline" | "air_traffic" | "weather" | "security";

export const CAUSE_LABELS: Record<Cause, string> = {
  late_aircraft: "Plane arrived late",
  airline: "Airline operations",
  air_traffic: "Air traffic control",
  weather: "Weather",
  security: "Security",
};

export interface DepartureStats {
  departures: number;
  late_share: number;
  cancel_share: number;
  avg_late_delay_min: number;
}

export interface HeatmapCell {
  weekday: number;
  hour: number;
  flights: number;
  late_share: number;
}

export interface RouteRow {
  dest: string;
  flights: number;
  cancel_share: number;
  late_share: number;
}

export interface AirportSummary {
  code: string;
  name: string;
  city: string;
  region: string;
  stats: DepartureStats;
  heatmap: HeatmapCell[];
  best_hours: { hour: number; late_share: number; flights: number }[];
  causes: Record<Cause, number>;
  routes: { busiest: RouteRow[]; least_reliable: RouteRow[] };
  spread: { minutes: number; top_receivers: { airport: string; minutes: number }[] };
}

export interface AirportIndex {
  period: { from: string; to: string };
  national: DepartureStats & { causes: Record<Cause, number> };
  airports: ({ code: string; name: string; city: string; region: string } & DepartureStats)[];
}
