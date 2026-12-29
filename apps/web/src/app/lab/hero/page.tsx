import type { Metadata } from "next";
import { LabPanels } from "@/components/hero-lab/lab-panels";
import { loadDay } from "@/lib/og/replay-card";
import { US_BORDERS, US_OUTLINE } from "@/lib/replay/arcs";
import { REPLAY_DAYS } from "@/lib/replay/days";
import { heroData } from "@/lib/replay/hero-data";

export const metadata: Metadata = {
  title: "Hero design options · Ripple",
  robots: { index: false, follow: false },
};

async function labData() {
  "use cache";
  const featured = REPLAY_DAYS[0];
  const day = await loadDay(featured.date);
  const tzLabel =
    new Intl.DateTimeFormat("en-US", { timeZone: day.time_zone, timeZoneName: "short" })
      .formatToParts(new Date(day.t0_utc))
      .find((p) => p.type === "timeZoneName")?.value ?? "";
  return {
    data: heroData(day),
    extras: {
      tzLabel,
      totals: { airports: featured.summary.spread_airports, minutes: featured.summary.spread_min },
      href: `/replay/${featured.date}`,
      sourceCode: featured.airport,
      label: `Watch the full replay of ${featured.title}`,
    },
  };
}

/** A hidden page for comparing home page hero designs. Not linked from the site. */
export default async function HeroLabPage() {
  const { data, extras } = await labData();
  return <LabPanels data={data} extras={extras} outline={US_OUTLINE} borders={US_BORDERS} />;
}
