import type { Metadata } from "next";
import Link from "next/link";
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

/** Regional airlines fly under a major airline's brand; say which, so the ranking reads. */
const BRANDS: Record<string, string> = {
  Envoy: "American Eagle",
  PSA: "American Eagle",
  Piedmont: "American Eagle",
  Republic: "for American, Delta, United",
  SkyWest: "for United, Delta, American, Alaska",
  Endeavor: "Delta Connection",
  Horizon: "for Alaska",
  Mesa: "United Express",
};

const longDay = (date: string) =>
  new Date(`${date}T12:00:00Z`).toLocaleDateString("en-US", {
    month: "long",
    day: "numeric",
    timeZone: "UTC",
  });

export default function ExplorePage() {
  const us = EXPLORE.national;
  const worst = [...EXPLORE.daily].sort((a, b) => b.late_share - a.late_share)[0];
  const ranked = new Set(AIRPORTS.airports.map((a) => a.code));
  // Both airline charts use one order (best on-time first), so each airline sits on the same
  // row in both and they can be compared side by side.
  const airlines = [...EXPLORE.airlines].sort((a, b) => b.on_time_share - a.on_time_share);
  const worstReplay = REPLAY_DAYS.find((d) => d.date === worst.date);
  // Arrivals, weighted by each month's flights, to match the arrival charts below.
  const arrivalsLate =
    EXPLORE.monthly.reduce((sum, m) => sum + m.late_share * m.flights, 0) /
    EXPLORE.monthly.reduce((sum, m) => sum + m.flights, 0);
  const lateMonth = [...EXPLORE.monthly].sort((a, b) => b.late_share - a.late_share)[0];
  const cancelMonth = [...EXPLORE.monthly].sort((a, b) => b.cancel_share - a.cancel_share)[0];
  const fullMonth = (m: string) =>
    new Date(`${m}-15T12:00:00Z`).toLocaleDateString("en-US", { month: "long", timeZone: "UTC" });
  const lateFinding = `Worst month: ${fullMonth(lateMonth.month)}, when ${pct(lateMonth.late_share, 0)} of flights arrived late.`;
  const cancelFinding = `Worst month: ${fullMonth(cancelMonth.month)}, when ${pct(cancelMonth.cancel_share)} of flights were cancelled.`;
  const dayFinding = `Worst day: ${longDay(worst.date)}, when ${pct(worst.late_share, 0)} of flights arrived late.`;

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
          {worstReplay ? (
            <Link
              href={`/replay/${worst.date}`}
              className="text-foreground underline underline-offset-4"
            >
              {longDay(worst.date)}
            </Link>
          ) : (
            longDay(worst.date)
          )}
          , when {pct(worst.late_share, 0)} of flights arrived late.
        </p>

        <div className="mt-8 grid grid-cols-2 gap-3 lg:grid-cols-4">
          <StatTile
            label="Flights"
            value={num(us.departures)}
            comparison={periodLabel(EXPLORE.period)}
          />
          <StatTile
            label="Arrived late (15+ min)"
            value={pct(arrivalsLate)}
            comparison={`Departures that left late: ${pct(us.late_share)}`}
          />
          <StatTile label="Flights cancelled" value={pct(us.cancel_share)} />
          <StatTile
            label="Delay minutes caused by a late plane"
            value={pct(us.causes.late_aircraft)}
            comparison="The biggest single cause"
          />
        </div>

        <div className="mt-6 grid gap-6">
          <ChartCard
            title={`Every day, ${periodLabel(EXPLORE.period)}`}
            description={`Share of flights that arrived 15+ minutes late. ${dayFinding} Outlined days have a replay.`}
          >
            <DelayCalendar days={EXPLORE.daily} replays={REPLAY_DAYS} finding={dayFinding} />
            {/* The replay days as plain links too: reachable by keyboard and screen reader. */}
            <p className="mt-3 text-sm text-muted">
              Replays:{" "}
              {[...REPLAY_DAYS]
                .sort((a, b) => a.date.localeCompare(b.date))
                .map((d, i) => (
                  <span key={d.date}>
                    {i > 0 && " · "}
                    <Link
                      href={`/replay/${d.date}`}
                      className="text-foreground underline decoration-current/30 underline-offset-4 hover:decoration-current"
                    >
                      {d.title}
                    </Link>
                  </span>
                ))}
            </p>
          </ChartCard>

          <div className="grid gap-6 lg:grid-cols-2">
            <ChartCard title="Flights arriving late, by month" description={lateFinding}>
              <TrendLine
                title="Arrived late"
                finding={lateFinding}
                points={EXPLORE.monthly.map((m) => ({
                  label: monthLabel(m.month),
                  value: m.late_share,
                }))}
              />
            </ChartCard>
            <ChartCard title="Flights cancelled, by month" description={cancelFinding}>
              <TrendLine
                title="Cancelled"
                finding={cancelFinding}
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
              description="Arrived less than 15 minutes late. Regional airlines show the brand they fly for."
            >
              <RankedBars
                label="Airlines ranked by on-time arrivals"
                valueLabel="On time"
                rows={airlines.map((a) => ({
                  name: a.name,
                  note: BRANDS[a.name],
                  value: a.on_time_share,
                  flights: a.flights,
                }))}
              />
            </ChartCard>
            <ChartCard
              title="How often delay is passed on"
              description={
                <>
                  Share of each airline's flights that left late partly because the plane arrived
                  late, so delay was passed on from its previous flight. Same order as the chart
                  beside it.{" "}
                  <Link href="/about#chains" className="underline underline-offset-4">
                    How delay is traced
                  </Link>
                </>
              }
            >
              <RankedBars
                label="Share of each airline's flights with delay passed on, in on-time order"
                valueLabel="Delay passed on"
                rows={airlines.map((a) => ({
                  name: a.name,
                  note: BRANDS[a.name],
                  value: a.carried_in_share,
                  flights: a.flights,
                }))}
              />
            </ChartCard>
          </div>

          <ChartCard
            title="Airports that passed on the most delay"
            description="Hours of delay passed on by planes leaving each airport late to their next flights elsewhere."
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
