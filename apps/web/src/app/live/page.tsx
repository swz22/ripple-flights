import type { Metadata } from "next";
import { LiveView } from "@/components/live/live-view";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import { AIRPORT_PLACES, AIRPORTS, loadAirport } from "@/lib/analytics/data";
import type { NormalTable } from "@/lib/live/normal";

export const metadata: Metadata = {
  title: "Live · Ripple",
  description:
    "Every airliner over the US right now, and which airports the FAA reports as delayed.",
};

/** Weekday-and-hour late shares for the busiest airports, built once when the site builds. */
async function normalTable(): Promise<NormalTable> {
  const table: NormalTable = {};
  for (const { code } of AIRPORTS.airports) {
    const airport = await loadAirport(code);
    if (!airport) continue;
    const cells: (number | null)[] = Array(7 * 24).fill(null);
    for (const c of airport.heatmap) cells[c.weekday * 24 + c.hour] = c.late_share;
    table[code] = { tz: AIRPORT_PLACES[code][3], overall: airport.stats.late_share, cells };
  }
  return table;
}

export default async function LivePage() {
  return (
    <div data-always-dark className="theme-dark flex flex-1 flex-col bg-[#060a14]">
      <SiteHeader width="full" />
      <LiveView airportPages={AIRPORTS.airports.map((a) => a.code)} normals={await normalTable()} />
      <SiteFooter width="full" />
    </div>
  );
}
