import type { Metadata } from "next";
import { MeterList } from "@/components/airports/meter-list";
import { StatTile } from "@/components/airports/stat-tile";
import { ChartCard } from "@/components/charts/table-view";
import { DelayCalendar } from "@/components/explore/delay-calendar";
import { RankedBars } from "@/components/explore/ranked-bars";
import { TrendLine } from "@/components/explore/trend-line";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import { AIRPORTS, periodLabel } from "@/lib/analytics/data";
import { EXPLORE, monthLabel } from "@/lib/analytics/explore";
import { REPLAY_DAYS } from "@/lib/replay/days";
import { PAGE_WIDTH } from "@/lib/ui/widths";

export const metadata: Metadata = {
  title: "Explore · Ripple",
  description:
    "US flight delays across 2026: the worst days, monthly trends, airlines and airports.",
};

const pct = (share: number, digits = 1) => `${(share * 100).toFixed(digits)}%`;
const num = (n: number) => Math.round(n).toLocaleString("en-US");

export default function ExplorePage() {
  const us = EXPLORE.national;
  const worst = [...EXPLORE.daily].sort((a, b) => b.late_share - a.late_share)[0];
  const ranked = new Set(AIRPORTS.airports.map((a) => a.code));
  const byCarry = [...EXPLORE.airlines].sort((a, b) => b.carried_in_share - a.carried_in_share);

  return (
    <>
      <SiteHeader />
      <main id="main" tabIndex={-1} className={`mx-auto w-full pt-8 pb-24 ${PAGE_WIDTH.wide}`}>
        <p className="text-xs font-medium uppercase tracking-[0.2em] text-sky-700 dark:text-sky-300/80">
          Explore
        </p>
        <h1 className="mt-3 text-4xl font-semibold tracking-tight">US flight delays in 2026</h1>
        <p className="mt-4 max-w-2xl leading-relaxed text-muted">
          {num(us.departures)} flights from {periodLabel(EXPLORE.period)}. The worst day was{" "}
          {new Date(`${worst.date}T12:00:00Z`).toLocaleDateString("en-US", {
            month: "long",
            day: "numeric",
            timeZone: "UTC",
          })}
          , when {pct(worst.late_share, 0)} of flights arrived late.
        </p>

        <div className="mt-8 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <StatTile
            label="Flights"
            value={num(us.departures)}
            comparison={periodLabel(EXPLORE.period)}
          />
          <StatTile
            label="Departures left late"
            value={pct(us.late_share)}
            comparison="15 or more minutes"
          />
          <StatTile label="Flights cancelled" value={pct(us.cancel_share)} />
          <StatTile
            label="Delay caused by a late plane"
            value={pct(us.causes.late_aircraft)}
            comparison="The biggest single cause"
          />
        </div>

        <div className="mt-6 grid gap-6">
          <ChartCard
            title="Every day of 2026"
            description="Share of flights that arrived 15+ minutes late. Outlined days have a replay; click one to watch it."
          >
            <DelayCalendar days={EXPLORE.daily} replays={REPLAY_DAYS} />
          </ChartCard>

          <div className="grid gap-6 lg:grid-cols-2">
            <ChartCard title="Flights arriving late, by month">
              <TrendLine
                title="Arrived late"
                points={EXPLORE.monthly.map((m) => ({
                  label: monthLabel(m.month),
                  value: m.late_share,
                }))}
              />
            </ChartCard>
            <ChartCard title="Flights cancelled, by month">
              <TrendLine
                title="Cancelled"
                points={EXPLORE.monthly.map((m) => ({
                  label: monthLabel(m.month),
                  value: m.cancel_share,
                }))}
              />
            </ChartCard>
          </div>

          <div className="grid gap-6 lg:grid-cols-2">
            <ChartCard
              title="On-time arrivals by airline"
              description="Arrived less than 15 minutes late. Regional airlines fly for the major brands."
            >
              <RankedBars
                label="Airlines ranked by on-time arrivals"
                valueLabel="On time"
                rows={EXPLORE.airlines.map((a) => ({
                  name: a.name,
                  value: a.on_time_share,
                  flights: a.flights,
                }))}
              />
            </ChartCard>
            <ChartCard
              title="How often delay is passed on"
              description="Share of each airline's flights that left late partly because the plane arrived late."
            >
              <RankedBars
                label="Airlines ranked by share of flights carrying delay in"
                valueLabel="Carried delay in"
                rows={byCarry.map((a) => ({
                  name: a.name,
                  value: a.carried_in_share,
                  flights: a.flights,
                }))}
              />
            </ChartCard>
          </div>

          <ChartCard
            title="Airports that spread the most delay"
            description="Hours of delay carried by planes from each airport to flights at other airports."
          >
            <MeterList
              label="Airports ranked by delay passed on to other airports"
              max={EXPLORE.top_spreaders[0].minutes}
              twoColumns
              rows={EXPLORE.top_spreaders.map((s) => ({
                code: s.airport,
                value: s.minutes,
                figure: `${num(s.minutes / 60)} hrs`,
                href: ranked.has(s.airport) ? `/airports/${s.airport}` : undefined,
              }))}
            />
          </ChartCard>
        </div>
      </main>
      <SiteFooter />
    </>
  );
}
