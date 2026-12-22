import Link from "next/link";
import { ApiStatus } from "@/components/api-status";
import { SiteHeader } from "@/components/site-header";
import { REPLAY_DAYS } from "@/lib/replay/days";

const number = (n: number) => n.toLocaleString("en-US");

export default function Home() {
  const [featured, ...others] = REPLAY_DAYS;
  return (
    <>
      <SiteHeader />
      <main className="flex flex-1 flex-col items-center px-6 pt-12 pb-20 sm:pt-20 sm:pb-28">
        <section className="flex flex-col items-center gap-6 text-center">
          <h1 className="text-5xl font-semibold tracking-tight sm:text-6xl">Ripple</h1>
          <p className="max-w-md text-lg text-muted">
            See how US flight delays start, spread and ripple across the country.
          </p>
          <Link
            href={`/replay/${featured.date}`}
            className="group inline-flex items-center gap-2 rounded-full bg-foreground px-5 py-2.5 text-sm font-medium text-background shadow-sm transition hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-400"
          >
            Watch a delay replay
            <span aria-hidden="true" className="transition group-hover:translate-x-0.5">
              →
            </span>
          </Link>
          <p className="max-w-sm text-xs text-muted">
            {featured.title}. {featured.kicker}
          </p>
          <Link
            href="/live"
            className="inline-flex items-center gap-2 text-sm text-muted transition hover:text-foreground"
          >
            <span className="size-2 rounded-full bg-emerald-500" aria-hidden="true" />
            Or see US airspace live right now
          </Link>
          <ApiStatus />
        </section>

        <section aria-labelledby="more-days" className="mt-20 w-full max-w-3xl">
          <h2 id="more-days" className="text-sm font-medium uppercase tracking-[0.18em] text-muted">
            More replay days
          </h2>
          <ul className="mt-4 grid gap-3 sm:grid-cols-2">
            {others.map((day) => (
              <li key={day.date}>
                <Link
                  href={`/replay/${day.date}`}
                  className="block h-full rounded-2xl border border-current/10 p-5 transition hover:border-current/25 hover:bg-current/[0.03] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-400"
                >
                  <p className="font-medium">{day.title}</p>
                  <p className="mt-1 text-sm leading-relaxed text-muted">{day.kicker}</p>
                  <p className="mt-3 font-mono text-xs text-muted">
                    {number(day.summary.spread_min)} min passed on ·{" "}
                    {number(day.summary.spread_airports)} airports
                  </p>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      </main>
    </>
  );
}
