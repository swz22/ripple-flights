import type { Metadata } from "next";
import { MeterList } from "@/components/airports/meter-list";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import { AIRPORTS, periodLabel } from "@/lib/analytics/data";
import { PAGE_WIDTH } from "@/lib/ui/widths";

export const metadata: Metadata = {
  title: "Airports · Ripple",
  description: "How often departures run late at the 50 busiest US airports.",
};

const pct = (share: number) => `${(share * 100).toFixed(0)}%`;

export default function AirportsPage() {
  const sorted = [...AIRPORTS.airports].sort((a, b) => b.late_share - a.late_share);
  const max = sorted[0].late_share;
  return (
    <>
      <SiteHeader />
      <main id="main" tabIndex={-1} className={`mx-auto w-full pt-8 pb-24 ${PAGE_WIDTH.wide}`}>
        <p className="text-xs font-medium uppercase tracking-[0.2em] text-sky-700 dark:text-sky-300/80">
          Airports
        </p>
        <h1 className="mt-3 text-4xl font-semibold tracking-tight">Where departures run late</h1>
        <p className="mt-4 max-w-2xl leading-relaxed text-muted">
          The 50 busiest US airports, ranked by the share of departures leaving 15 or more minutes
          late, {periodLabel(AIRPORTS.period)}. Across the US it was{" "}
          <strong className="text-foreground">{pct(AIRPORTS.national.late_share)}</strong>. Pick an
          airport for the best times to fly, what causes its delays, and where they spread.
        </p>
        <div className="mt-10">
          <MeterList
            label="Airports ranked by share of late departures"
            max={max}
            twoColumns
            rows={sorted.map((a) => ({
              code: a.code,
              value: a.late_share,
              figure: `${pct(a.late_share)} late`,
              detail: `${a.departures.toLocaleString("en-US")} departures`,
              href: `/airports/${a.code}`,
            }))}
          />
        </div>
      </main>
      <SiteFooter />
    </>
  );
}
