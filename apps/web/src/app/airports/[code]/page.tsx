import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CauseBars } from "@/components/airports/cause-bars";
import { DelayHeatmap } from "@/components/airports/delay-heatmap";
import { MeterList } from "@/components/airports/meter-list";
import { comparePoints, StatTile } from "@/components/airports/stat-tile";
import { ChartCard } from "@/components/charts/table-view";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import { AIRPORTS, hourLabel, loadAirport, periodLabel } from "@/lib/analytics/data";
import { REPLAY_DAYS } from "@/lib/replay/days";
import { PAGE_WIDTH } from "@/lib/ui/widths";

export function generateStaticParams() {
  return AIRPORTS.airports.map(({ code }) => ({ code }));
}

export async function generateMetadata({
  params,
}: PageProps<"/airports/[code]">): Promise<Metadata> {
  const { code } = await params;
  const airport = AIRPORTS.airports.find((a) => a.code === code);
  if (!airport) return { title: "Ripple" };
  return {
    title: `${code} delays · Ripple`,
    description: `When departures from ${airport.name} run late, why, and where the delay spreads.`,
  };
}

const pct = (share: number) => `${(share * 100).toFixed(1)}%`;
const whole = (share: number) => `${Math.round(share * 100)}%`;
const num = (n: number) => Math.round(n).toLocaleString("en-US");

export default async function AirportPage({ params }: PageProps<"/airports/[code]">) {
  const { code } = await params;
  const airport = await loadAirport(code);
  if (!airport) notFound();
  const us = AIRPORTS.national;
  const s = airport.stats;
  const best = airport.best_hours[0];
  const replays = REPLAY_DAYS.filter((d) => d.airport === code);
  // Both route lists share one scale, so bars side by side compare honestly.
  const routeMax = Math.max(
    ...[...airport.routes.busiest, ...airport.routes.least_reliable].map((r) => r.late_share),
  );
  const receiverMax = airport.spread.top_receivers[0]?.minutes ?? 1;

  return (
    <>
      <SiteHeader />
      <main id="main" tabIndex={-1} className={`mx-auto w-full pt-6 pb-24 ${PAGE_WIDTH.wide}`}>
        <nav aria-label="Breadcrumb" className="text-sm text-muted">
          <Link href="/airports" className="hover:text-foreground">
            Airports
          </Link>{" "}
          / {code}
        </nav>
        <h1 className="mt-3 text-3xl font-semibold tracking-tight text-balance sm:text-4xl">
          {airport.name}
        </h1>
        <p className="mt-2 text-muted">
          {airport.city}, {airport.region} · {num(s.departures)} departures,{" "}
          {periodLabel(AIRPORTS.period)}
        </p>

        <div className="mt-8 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <StatTile
            label="Departures left late"
            value={pct(s.late_share)}
            comparison={comparePoints(s.late_share, us.late_share)}
          />
          <StatTile
            label="Flights cancelled"
            value={pct(s.cancel_share)}
            comparison={comparePoints(s.cancel_share, us.cancel_share)}
          />
          <StatTile
            label="Average delay when late"
            value={`${Math.round(s.avg_late_delay_min)} min`}
            comparison={`US average: ${Math.round(us.avg_late_delay_min)} min`}
          />
          <StatTile
            label="Delay passed on to other airports"
            value={`${num(airport.spread.minutes / 60)} hrs`}
            comparison="Carried by late planes to their next flights"
          />
        </div>

        <div className="mt-6 grid gap-6">
          <div className="grid gap-6 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
            <ChartCard
              title="When departures run late"
              description={
                best ? (
                  <>
                    Fly early: departures scheduled at {hourLabel(best.hour)} left late{" "}
                    <strong className="text-foreground">{whole(best.late_share)}</strong> of the
                    time, against {whole(s.late_share)} across the whole day. Times are local. Blank
                    cells had fewer than 30 departures.
                  </>
                ) : (
                  "Times are local. Blank cells had fewer than 30 departures."
                )
              }
            >
              <DelayHeatmap cells={airport.heatmap} airport={code} />
            </ChartCard>

            <ChartCard
              title="What causes the delay"
              description="Share of delay minutes on late flights from here, by the cause the airline reported."
            >
              <CauseBars airport={code} causes={airport.causes} national={us.causes} />
            </ChartCard>
          </div>

          <div className="grid gap-6 md:grid-cols-2 xl:grid-cols-3">
            <ChartCard
              title="Busiest routes"
              description="Share of departures that left 15+ min late."
            >
              <MeterList
                label={`Busiest routes from ${code}`}
                max={routeMax}
                rows={airport.routes.busiest.map((r) => ({
                  code: r.dest,
                  value: r.late_share,
                  figure: `${whole(r.late_share)} late`,
                  detail: `${num(r.flights)} flights`,
                }))}
              />
            </ChartCard>
            <ChartCard
              title="Least reliable routes"
              description="Routes with at least 200 flights, ranked by share of late departures."
            >
              <MeterList
                label={`Least reliable routes from ${code}`}
                max={routeMax}
                rows={airport.routes.least_reliable.map((r) => ({
                  code: r.dest,
                  value: r.late_share,
                  figure: `${whole(r.late_share)} late`,
                  detail: `${num(r.flights)} flights`,
                }))}
              />
            </ChartCard>
            <ChartCard
              title={`Where ${code}'s delay went`}
              description="Airports that received the most delay from planes leaving here late."
            >
              <MeterList
                label={`Airports receiving the most delay from ${code}`}
                max={receiverMax}
                rows={airport.spread.top_receivers.map((r) => ({
                  code: r.airport,
                  value: r.minutes,
                  figure: `${num(r.minutes / 60)} hrs`,
                }))}
              />
              {replays.length > 0 && (
                <p className="mt-5 text-sm">
                  Watch it happen:{" "}
                  {replays.map((d, i) => (
                    <span key={d.date}>
                      {i > 0 && " · "}
                      <Link href={`/replay/${d.date}`} className="underline underline-offset-4">
                        {d.title.replace(`${d.place}, `, "")} replay
                      </Link>
                    </span>
                  ))}
                </p>
              )}
            </ChartCard>
          </div>
        </div>
      </main>
      <SiteFooter />
    </>
  );
}
