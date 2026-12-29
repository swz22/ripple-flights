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
  const day = await loadDay(REPLAY_DAYS[0].date);
  return heroData(day);
}

/** A hidden page for comparing home page hero designs. Not linked from the site. */
export default async function HeroLabPage() {
  return <LabPanels data={await labData()} outline={US_OUTLINE} borders={US_BORDERS} />;
}
