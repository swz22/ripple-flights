import type { Metadata } from "next";
import { LiveView } from "@/components/live/live-view";
import { SiteHeader } from "@/components/site-header";
import { AIRPORTS } from "@/lib/analytics/data";

export const metadata: Metadata = {
  title: "Live · Ripple",
  description:
    "Every airliner over the US right now, and which airports the FAA reports as delayed.",
};

export default function LivePage() {
  return (
    <div className="dark flex flex-1 flex-col bg-[#060a14] text-slate-100">
      <SiteHeader />
      <LiveView airportPages={AIRPORTS.airports.map((a) => a.code)} />
    </div>
  );
}
