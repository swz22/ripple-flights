import type { Metadata } from "next";
import Link from "next/link";
import type React from "react";
import { HeroAnimation } from "@/components/home/hero-animation";
import { MiniCalendar, MiniHeatmap, MiniMap } from "@/components/home/mini-visuals";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import { AIRPORTS, loadAirport } from "@/lib/analytics/data";
import { EXPLORE } from "@/lib/analytics/explore";
import { loadDay } from "@/lib/og/replay-card";
import { US_BORDERS, US_OUTLINE } from "@/lib/replay/arcs";
import { REPLAY_DAYS } from "@/lib/replay/days";
import { heroData } from "@/lib/replay/hero-data";
import { PAGE_WIDTH } from "@/lib/ui/widths";

const number = (n: number) => n.toLocaleString("en-US");
const pct = (share: number, digits = 0) => `${(share * 100).toFixed(digits)}%`;

export const metadata: Metadata = {
  title: "Ripple · How US flight delays spread, plane by plane",
};

/** The early-versus-late finding, from every airport's hourly figures (weighted by flights). */
async function hourFindings() {
  const airports = await Promise.all(AIRPORTS.airports.map((a) => loadAirport(a.code)));
  const byHour = new Map<number, { late: number; flights: number }>();
  let bestEarly = 0;
  for (const a of airports) {
    if (!a) continue;
    for (const c of a.heatmap) {
      const h = byHour.get(c.hour) ?? { late: 0, flights: 0 };
      h.late += c.late_share * c.flights;
      h.flights += c.flights;
      byHour.set(c.hour, h);
    }
    if ([5, 6].includes(a.best_hours[0]?.hour ?? -1)) bestEarly++;
  }
  const share = (hour: number) => {
    const h = byHour.get(hour);
    return h?.flights ? h.late / h.flights : 0;
  };
  return { sixAm: share(6), eightPm: share(20), bestEarly, airports: airports.length };
}

/** Read once when the site builds: the hero's data and DFW's heatmap for the Airports card. */
async function homeData() {
  "use cache";
  const featured = REPLAY_DAYS[0];
  const day = await loadDay(featured.date);
  const tzLabel =
    new Intl.DateTimeFormat("en-US", { timeZone: day.time_zone, timeZoneName: "short" })
      .formatToParts(new Date(day.t0_utc))
      .find((p) => p.type === "timeZoneName")?.value ?? "";
  return {
    dfw: await loadAirport("DFW"),
    hours: await hourFindings(),
    // Only the flights the animation draws, to keep the page light.
    hero: heroData(day, 120),
    extras: {
      tzLabel,
      totals: { airports: featured.summary.spread_airports, minutes: featured.summary.spread_min },
      href: `/replay/${featured.date}`,
      sourceCode: featured.airport,
      label: `Watch the full replay of ${featured.title}`,
    },
  };
}

export default async function Home() {
  const featured = REPLAY_DAYS[0];
  const { dfw, hero, extras, hours } = await homeData();
  const lateAircraft = EXPLORE.national.causes.late_aircraft;
  const carried = (name: string) =>
    EXPLORE.airlines.find((a) => a.name === name)?.carried_in_share ?? 0;
  const busiest = AIRPORTS.airports.slice(0, 30).map((a) => a.code);

  return (
    <>
      {/* Always-dark hero, with the menu on top of it. The hero is part of the main area,
          so "Skip to content" lands on the headline. */}
      <div className="theme-dark bg-[#060a14]">
        <SiteHeader width="full" />
      </div>
      <main id="main" tabIndex={-1}>
        <div className="theme-dark bg-[#060a14]">
          <section
            className={`mx-auto grid w-full items-center gap-8 pt-4 pb-14 lg:grid-cols-[minmax(0,5fr)_minmax(0,8fr)] lg:pt-8 lg:pb-20 ${PAGE_WIDTH.full}`}
          >
            <div className="max-w-xl">
              <p className="text-xs font-medium uppercase tracking-[0.2em] text-sky-300/80">
                Flight delays traced plane by plane
              </p>
              <h1 className="mt-4 text-4xl font-semibold tracking-tight text-balance sm:text-5xl lg:text-6xl">
                See how one airport's bad day ripples across the country.
              </h1>
              <p className="mt-5 text-lg leading-relaxed text-slate-400">
                On {featured.title.replace(`${featured.place}, `, "")}, delays at {featured.place}{" "}
                spread to {number(featured.summary.spread_airports)} other airports. Ripple follows
                every US airliner to show where delays start and how far they travel.
              </p>
              <div className="mt-8 flex flex-wrap items-center gap-3">
                <Link
                  href={`/replay/${featured.date}`}
                  className="group inline-flex items-center gap-2 rounded-full bg-sky-300 px-5 py-2.5 text-sm font-medium text-slate-950 shadow-[0_0_24px_rgba(125,211,252,0.3)] transition hover:bg-sky-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-200"
                >
                  Watch the replay
                  <span aria-hidden="true" className="transition group-hover:translate-x-0.5">
                    →
                  </span>
                </Link>
                <Link
                  href="/live"
                  className="inline-flex items-center gap-2 rounded-full border border-white/15 px-5 py-2.5 text-sm text-slate-200 transition hover:border-white/30 hover:bg-white/5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-200"
                >
                  <span className="size-2 rounded-full bg-emerald-400" aria-hidden="true" />
                  See US airspace live
                </Link>
              </div>
              <p className="mt-6 text-sm text-slate-400">
                Built from {number(EXPLORE.national.departures)} public flight records, traced plane
                by plane.{" "}
                <Link
                  href="/about"
                  className="text-slate-200 underline underline-offset-4 hover:text-white"
                >
                  How it's built
                </Link>
              </p>
            </div>
            <figure>
              <div className="aspect-[975/646] w-full">
                <HeroAnimation
                  data={hero}
                  outline={US_OUTLINE}
                  borders={US_BORDERS}
                  extras={extras}
                />
              </div>
              <figcaption className="mt-2 text-right text-xs text-slate-400">
                Each comet is a real delayed flight in {featured.airport}'s delay chains. Click or
                tap the map to watch the full replay.
              </figcaption>
            </figure>
          </section>
        </div>

        <div className={`mx-auto w-full pt-16 pb-24 ${PAGE_WIDTH.full}`}>
          <section aria-labelledby="explore-heading">
            <h2
              id="explore-heading"
              className="text-sm font-medium uppercase tracking-[0.18em] text-muted"
            >
              Explore Ripple
            </h2>
            <ul className="mt-5 grid gap-4 sm:grid-cols-3">
              <EntryCard
                href="/live"
                title="Live"
                text="Every airliner over the US right now, with FAA ground stops and delays."
                visual={<MiniMap codes={busiest} />}
              />
              <EntryCard
                href="/airports"
                title="Airports"
                text="When departures run late at the 50 busiest airports, why, and where the delay goes."
                visual={dfw ? <MiniHeatmap cells={dfw.heatmap} /> : null}
              />
              <EntryCard
                href="/explore"
                title="Explore 2026"
                text={`${number(EXPLORE.national.departures)} flights: every day, the monthly trends and the airlines.`}
                visual={<MiniCalendar days={EXPLORE.daily} />}
              />
            </ul>
          </section>

          <section aria-labelledby="findings-heading" className="mt-20">
            <h2
              id="findings-heading"
              className="text-sm font-medium uppercase tracking-[0.18em] text-muted"
            >
              What the data shows
            </h2>
            <ul className="mt-5 grid gap-4 lg:grid-cols-3">
              <Finding
                figure={pct(lateAircraft, 1)}
                text="of delay on late flights comes from the plane arriving late. That's more than airline problems, air traffic control or weather."
                href="/about"
                link="How delays are traced"
              />
              <Finding
                figure={pct(carried("Southwest"))}
                text={`of Southwest flights carried delay in from the plane's previous flight, against ${pct(carried("Delta"))} for Delta. Planes that hop from city to city pass delay on.`}
                href="/explore"
                link="Compare airlines"
              />
              <Finding
                figure="6 AM"
                text={`is the time to fly. At the ${hours.airports} busiest airports, 6 AM departures leave late ${pct(hours.sixAm)} of the time, against ${pct(hours.eightPm)} at 8 PM. At ${hours.bestEarly} of them, 5 or 6 AM is the most reliable hour.`}
                href="/airports"
                link="Find your airport"
              />
            </ul>
          </section>

          <section aria-labelledby="days-heading" className="mt-20">
            <h2
              id="days-heading"
              className="text-sm font-medium uppercase tracking-[0.18em] text-muted"
            >
              Replay days
            </h2>
            {/* Five days with no gap and no stretched card: three across, then two equal
                halves on wide screens; two across on tablets, with the last one full width. */}
            <ul className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-6">
              {REPLAY_DAYS.map((d, i) => (
                <li
                  key={d.date}
                  className={`${i < 3 ? "lg:col-span-2" : "lg:col-span-3"} ${
                    i === REPLAY_DAYS.length - 1 ? "sm:col-span-2" : ""
                  }`}
                >
                  <Link
                    href={`/replay/${d.date}`}
                    className="block h-full rounded-2xl border border-current/10 p-5 transition hover:border-current/25 hover:bg-current/[0.03] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-400"
                  >
                    <h3 className="font-medium">{d.title}</h3>
                    <p className="mt-1 text-sm leading-relaxed text-muted">{d.kicker}</p>
                    <p className="mt-3 font-mono text-xs text-muted">
                      {number(d.summary.spread_min)} min passed on ·{" "}
                      {number(d.summary.spread_airports)} airports
                    </p>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        </div>
      </main>
      <SiteFooter width="full" />
    </>
  );
}

function EntryCard({
  href,
  title,
  text,
  visual,
}: {
  href: string;
  title: string;
  text: string;
  visual: React.ReactNode;
}) {
  return (
    <li>
      <Link
        href={href}
        className="group flex h-full flex-col rounded-2xl border border-current/10 p-5 transition hover:border-current/25 hover:bg-current/[0.03] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-400"
      >
        <div className="flex h-24 items-center justify-center overflow-hidden text-sky-700 dark:text-sky-300">
          <div className="w-full max-w-56">{visual}</div>
        </div>
        <h3 className="mt-4 font-medium">
          {title}{" "}
          <span aria-hidden="true" className="inline-block transition group-hover:translate-x-0.5">
            →
          </span>
        </h3>
        <p className="mt-1 text-sm leading-relaxed text-muted">{text}</p>
      </Link>
    </li>
  );
}

function Finding({
  figure,
  text,
  href,
  link,
}: {
  figure: string;
  text: string;
  href: string;
  link: string;
}) {
  return (
    <li className="flex flex-col rounded-2xl border border-current/10 p-6">
      <p className="text-4xl font-semibold tracking-tight">{figure}</p>
      <p className="mt-3 flex-1 leading-relaxed text-muted">{text}</p>
      <Link
        href={href}
        className="mt-4 text-sm text-sky-700 underline-offset-4 hover:underline dark:text-sky-300"
      >
        {link} →
      </Link>
    </li>
  );
}
