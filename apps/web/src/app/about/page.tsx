import type { Metadata } from "next";
import Link from "next/link";
import type React from "react";
import { ChainDiagram } from "@/components/about/chain-diagram";
import { ContentsNav } from "@/components/about/contents-nav";
import { SiteFooter } from "@/components/site-footer";
import { GITHUB_URL, SiteHeader } from "@/components/site-header";
import { REPLAY_DAYS } from "@/lib/replay/days";
import { PAGE_WIDTH } from "@/lib/ui/widths";

export const metadata: Metadata = {
  title: "How it's built · Ripple",
  description:
    "How Ripple traces flight delays plane by plane, how the model was checked against " +
    "airline reports, and the trade-offs behind the app.",
};

/** Turnaround assumption vs. agreement with airlines' "late aircraft" reports, July 2026. */
const CALIBRATION = [
  { minTurn: 30, agree: 75, totals: 61 },
  { minTurn: 40, agree: 80, totals: 71 },
  { minTurn: 45, agree: 81, totals: 75 },
  { minTurn: 50, agree: 82, totals: 78, chosen: true },
  { minTurn: 55, agree: 82, totals: 80 },
  { minTurn: 60, agree: 82, totals: 82 },
];

/** A real chain from the June 7, 2026 replay (aircraft N154AA). Times in CDT. */
const EXAMPLE_CHAIN = [
  { route: "DFW → PHL", flight: "AA 415 · 7:30 AM", left: 52, note: "Delayed at DFW." },
  {
    route: "PHL → DFW",
    flight: "AA 415 · 11:51 AM",
    left: 52,
    note: "Plane arrived 50 min late. 10 min absorbed by spare ground time, 40 passed on, 12 new.",
  },
  {
    route: "DFW → MCO",
    flight: "AA 2791 · 4:26 PM",
    left: 104,
    note: "Picked up 44 more minutes waiting to land in the storm. Arrived 96 min late, 5 absorbed, 91 passed on, 13 new.",
  },
];

const PIPELINE = [
  {
    title: "Download",
    body: "BTS monthly flight files and OurAirports locations, all public data.",
  },
  {
    title: "Clean and check",
    body: "Keep 22 of 109 columns, fix types, reject months that fail checks. 286 MB of CSV becomes a 10 MB Parquet file.",
  },
  {
    title: "Trace chains",
    body: "Link each plane's flights by tail number and split every delay into carried, absorbed and new.",
  },
  {
    title: "Rank and export",
    body: "Find the days delay spread furthest, then write each one as a compact file the website loads directly.",
  },
];

/** The page's sections, for the "On this page" list. Ids match each Section below. */
const CONTENTS = [
  { id: "data", label: "The data" },
  { id: "chains", label: "Following a plane" },
  { id: "checking", label: "Checking the model" },
  { id: "findings", label: "What the data shows" },
  { id: "built", label: "Pipeline and stack" },
  { id: "trade-offs", label: "Trade-offs" },
  { id: "limits", label: "Limits" },
];

export default function AboutPage() {
  const replay = REPLAY_DAYS[0];
  return (
    <>
      <SiteHeader />
      {/* Large screens: a sticky contents list beside a wider text column. */}
      <main
        id="main"
        tabIndex={-1}
        className={`mx-auto w-full pt-8 pb-24 lg:grid lg:pb-48 lg:grid-cols-[12rem_minmax(0,46rem)] lg:justify-center lg:gap-16 ${PAGE_WIDTH.wide}`}
      >
        <ContentsNav items={CONTENTS} variant="side" />
        <article className="mx-auto max-w-2xl lg:max-w-none">
          <p className="text-xs font-medium uppercase tracking-[0.2em] text-sky-700 dark:text-sky-300/80">
            How it's built
          </p>
          <h1 className="mt-3 text-4xl font-semibold tracking-tight text-balance">
            Tracing a delay from one plane to the next
          </h1>
          <p className="mt-5 max-w-[62ch] text-lg leading-relaxed text-muted">
            When a storm hits a big airport, delays don't stay there. Late planes fly on to other
            cities and make those flights late too. Ripple follows every US airliner through its day
            to show where delays start and how far they travel.
          </p>
          <p className="mt-4 text-sm text-muted">
            By John Kim · Updated December 2026 ·{" "}
            <a href={GITHUB_URL} className="underline underline-offset-4 hover:text-foreground">
              Source on GitHub
            </a>
          </p>

          {/* The headline results first, for readers who won't scroll to "What the data shows". */}
          <div className="mt-8 rounded-xl border border-current/10 p-5">
            <p className="text-sm font-medium">In short</p>
            <ul className="mt-2 list-disc space-y-1.5 pl-5 text-sm leading-relaxed">
              <li>
                Late planes cause <Strong>40.5%</Strong> of delay minutes, more than any other
                cause.
              </li>
              <li>
                Ripple traces that delay flight by flight, and agrees with the airlines' own reports{" "}
                <Strong>83%</Strong> of the time.
              </li>
              <li>
                Some networks pass delay on far more than others:{" "}
                <Strong>28% of Southwest flights</Strong> carried delay in, against 9% for Delta.
              </li>
            </ul>
            <a href="#findings" className="mt-3 inline-block text-sm underline underline-offset-4">
              More findings
            </a>
          </div>

          <ContentsNav items={CONTENTS} variant="inline" />

          <Section id="data" title="The data">
            <p>
              Every domestic flight by a major US airline, from the Bureau of Transportation
              Statistics: <Strong>5.9 million flights</Strong> from January to October 2026, across
              361 airports and 13 airlines. Each record has the scheduled and actual times, the
              plane's tail number, and how the airline explained any delay of 15 minutes or more.
            </p>
            <p>
              Airport locations come from OurAirports. The{" "}
              <Link href="/live" className="underline underline-offset-4">
                live map
              </Link>{" "}
              uses aircraft positions from{" "}
              <a href="https://adsb.fi" className="underline underline-offset-4">
                adsb.fi
              </a>
              , a community network of receivers, and airport status from the FAA. Everything is
              public, and nothing is estimated from private sources.
            </p>
          </Section>

          <Section id="chains" title="Following a plane through its day">
            <p>
              Each plane's flights are put in order using its tail number. When a plane lands late
              and then takes off again, the delay is split three ways:
            </p>
            <dl className="grid gap-3 sm:grid-cols-3">
              <Term name="Absorbed">
                Soaked up by spare time on the ground, beyond a minimum turnaround.
              </Term>
              <Term name="Carried">Passed on to the plane's next departure.</Term>
              <Term name="New">
                Extra delay that started at that airport, such as weather or a crew problem.
              </Term>
            </dl>
            <p>
              A <Strong>delay chain</Strong> is a run of flights that keep carrying delay forward.
              Here is a real one from the{" "}
              <Link href={`/replay/${replay.date}`} className="underline underline-offset-4">
                June 7 replay
              </Link>{" "}
              (times are Central; airlines often use one flight number for both legs of a round
              trip, as with AA 415 here):
            </p>
            <ol className="space-y-2">
              {EXAMPLE_CHAIN.map((leg) => (
                <li key={leg.flight} className="rounded-xl border border-current/10 p-4">
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <span className="font-medium">{leg.route}</span>
                    <span className="text-xs text-muted">{leg.flight}</span>
                  </div>
                  <p className="mt-1 text-sm">
                    Left <Strong>{leg.left} min late</Strong>. {leg.note}
                  </p>
                </li>
              ))}
            </ol>
            <ChainDiagram
              legs={[
                { route: "DFW → PHL", carried: 0, added: 52, absorbed: 0 },
                { route: "PHL → DFW", carried: 40, added: 12, absorbed: 10 },
                { route: "DFW → MCO", carried: 91, added: 13, absorbed: 5 },
              ]}
            />
            <p>
              That one plane passed on <Strong>131 minutes</Strong> of delay in a single afternoon.
              Across all ten months, <Strong>16% of flights</Strong> left late partly because their
              plane arrived late.
            </p>
          </Section>

          <Section id="checking" title="Checking the model against the airlines">
            <p>
              The split depends on one assumption: how long a plane needs on the ground before it
              can leave again. Real turnarounds range from about 25 minutes for regional jets to
              over an hour for wide-bodies.
            </p>
            <p>
              Airlines separately report how much of each late flight was caused by a late incoming
              plane. That gives an independent check. I tried several turnaround times on July 2026
              and compared:
            </p>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <caption className="sr-only">
                  Agreement between Ripple's model and airline reports for different turnaround
                  assumptions, July 2026
                </caption>
                <thead>
                  <tr className="border-b border-current/15 text-left text-xs text-muted">
                    <th scope="col" className="py-2 pr-4 font-medium">
                      Minimum turnaround
                    </th>
                    <th scope="col" className="py-2 pr-4 font-medium">
                      Agrees a late plane contributed
                    </th>
                    <th scope="col" className="py-2 font-medium">
                      Model total vs. airlines' total
                    </th>
                  </tr>
                </thead>
                <tbody className="font-mono tabular-nums">
                  {CALIBRATION.map((row) => (
                    <tr
                      key={row.minTurn}
                      className={`border-b border-current/5 ${row.chosen ? "bg-sky-500/10 font-semibold" : ""}`}
                    >
                      <td className="py-2 pr-4">
                        {row.minTurn} min{row.chosen ? " (used)" : ""}
                      </td>
                      <td className="py-2 pr-4">{row.agree}%</td>
                      <td className="py-2">{row.totals}%</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p>
              Agreement stops improving at <Strong>50 minutes</Strong>. Longer turnarounds agree
              just as often and bring the totals closer to the airlines', but only by assuming every
              plane needs that long on the ground. Most of these flights are narrow-body and
              regional jets that turn around faster, so Ripple uses the shortest value that reaches
              the best agreement. Across all ten months (July included, so this isn't a fully
              held-out test) it agrees with the airlines <Strong>83% of the time</Strong>. Its
              totals come to about 81% of theirs, on purpose: it only counts delay up to how late
              the next flight actually left, while airlines measure against arrival time.
            </p>
          </Section>

          <Section id="findings" title="What the data shows">
            <ul className="list-disc space-y-2 pl-5">
              <li>
                <Strong>Late planes are the biggest single cause of delay:</Strong> 40.5% of delay
                minutes, ahead of airline operations (32.7%), air traffic control (20.7%) and
                weather (6.0%). About two-fifths of all delay is inherited from an earlier flight.
              </li>
              <li>
                <Strong>Some networks pass delay on more than others.</Strong> 28% of Southwest
                flights carried delay in from the plane's previous flight, against 9% for Delta and
                8% for United. Southwest flies planes through many cities a day instead of out and
                back from a hub, so one late start touches more places.
              </li>
              <li>
                <Strong>Smaller airports can spread delay just as badly.</Strong> Ranked by delay
                passed on per departure, the worst days of 2026 were at Chicago Midway and St.
                Louis, with Milwaukee and Dallas Love Field close behind, not the giant hubs.
              </li>
            </ul>
          </Section>

          <Section id="built" title="Pipeline and stack">
            <ol className="grid gap-3 sm:grid-cols-2">
              {PIPELINE.map((step, i) => (
                <li key={step.title} className="rounded-xl border border-current/10 p-4">
                  <p className="text-xs text-muted">Step {i + 1}</p>
                  <p className="mt-1 font-medium">{step.title}</p>
                  <p className="mt-1 text-sm leading-relaxed text-muted">{step.body}</p>
                </li>
              ))}
            </ol>
            <ul className="list-disc space-y-2 pl-5">
              <li>
                <Strong>Data pipeline:</Strong> Python with Polars. A month of flights is cleaned
                and traced in under a second.
              </li>
              <li>
                <Strong>Website:</Strong> Next.js and TypeScript, with deck.gl drawing about 3,000
                moving planes and hundreds of trails on the GPU.
              </li>
              <li>
                <Strong>Live data:</Strong> fetched on the server and shared by every visitor.
                Aircraft are fetched area by area, at least 1.1 seconds apart and at most every 90
                seconds, well inside adsb.fi's limit of one request a second, and only while someone
                is watching. If adsb.fi asks to slow down, the map stops asking and says so.
              </li>
              <li>
                <Strong>Quality:</Strong> tests for the pipeline, API and animation logic, run with
                linting and type checks on every push.
              </li>
            </ul>
          </Section>

          <Section id="trade-offs" title="Trade-offs">
            <ul className="list-disc space-y-2 pl-5">
              <li>
                <Strong>Static files instead of a server.</Strong> Past days never change, so each
                replay is computed once and served as a file. Hosting is free and replays can't go
                down. Each day is 1.7 MB, about 450 KB once compressed, stored as parallel columns
                rather than one object per flight.
              </li>
              <li>
                <Strong>A drawn map instead of a map service.</Strong> The US is drawn from public
                state shapes in a classic news-graphic projection. No API keys, no usage fees, and
                full control over the look. The cost: no zooming into streets, which this story
                doesn't need.
              </li>
              <li>
                <Strong>Computing on the visitor's device.</Strong> Each frame works out positions
                for 20,000 flights in the browser. It's fast on modern laptops and phones, and keeps
                the files small.
              </li>
            </ul>
          </Section>

          <Section id="limits" title="Limits">
            <ul className="list-disc space-y-2 pl-5">
              <li>
                Chains follow <Strong>aircraft only</Strong>. BTS doesn't record crews, so delays
                passed on by late pilots or flight attendants aren't traced.
              </li>
              <li>
                The 50-minute turnaround is one number for every plane, so chains for very small or
                very large aircraft are approximate.
              </li>
              <li>Delay causes are what airlines report, and airlines decide how to label them.</li>
              <li>
                Puerto Rico, Guam and the Virgin Islands don't fit the map projection, and routes to
                Alaska and Hawaii are hidden because those states are drawn as insets. Together
                these are about 1% of flights.
              </li>
              <li>
                BTS publishes each month about two months later, so replays and airport pages run
                through October 2026. The live map shows airliners over the continental US only, and
                its aircraft data comes from adsb.fi's free service, which can pause.
              </li>
            </ul>
          </Section>

          <p className="mt-14 text-sm text-muted">
            The full source code, pipeline and tests are on{" "}
            <a href={GITHUB_URL} className="underline underline-offset-4 hover:text-foreground">
              GitHub
            </a>
            .
          </p>
        </article>
      </main>
      <SiteFooter />
    </>
  );
}

function Section({
  id,
  title,
  children,
}: {
  id: string;
  title: string;
  children: React.ReactNode;
}) {
  return (
    <section id={id} className="mt-14 scroll-mt-8">
      <h2 className="text-xl font-semibold tracking-tight">{title}</h2>
      <div className="mt-4 space-y-4 leading-relaxed [&>p]:max-w-[68ch] [&>ul]:max-w-[68ch]">
        {children}
      </div>
    </section>
  );
}

function Term({ name, children }: { name: string; children: React.ReactNode }) {
  return (
    <div className="rounded-xl border border-current/10 p-4">
      <dt className="font-medium">{name}</dt>
      <dd className="mt-1 text-sm leading-relaxed text-muted">{children}</dd>
    </div>
  );
}

function Strong({ children }: { children: React.ReactNode }) {
  return <strong className="font-semibold">{children}</strong>;
}
