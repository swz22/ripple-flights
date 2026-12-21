import explore from "@/data/explore.json";
import type { Cause, DepartureStats } from "./types";

export interface ExploreData {
  period: { from: string; to: string };
  national: DepartureStats & { causes: Record<Cause, number> };
  monthly: { month: string; flights: number; late_share: number; cancel_share: number }[];
  daily: { date: string; flights: number; late_share: number }[];
  airlines: {
    airline: string;
    name: string;
    flights: number;
    on_time_share: number;
    cancel_share: number;
    carried_in_share: number;
  }[];
  top_spreaders: { airport: string; minutes: number; name?: string; city?: string }[];
}

export const EXPLORE = explore as unknown as ExploreData;

export function monthLabel(month: string): string {
  return new Date(`${month}-15T12:00:00Z`).toLocaleDateString("en-US", {
    month: "short",
    timeZone: "UTC",
  });
}
