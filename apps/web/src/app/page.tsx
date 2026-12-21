import Link from "next/link";
import { ApiStatus } from "@/components/api-status";
import { REPLAY_DAYS } from "@/lib/replay/types";

export default function Home() {
  const featured = REPLAY_DAYS[0];
  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-6 px-6 text-center">
      <h1 className="text-5xl font-semibold tracking-tight sm:text-6xl">Ripple</h1>
      <p className="max-w-md text-lg text-muted">
        See how US flight delays start, spread and ripple across the country.
      </p>
      <Link
        href={`/replay/${featured.date}`}
        className="group inline-flex items-center gap-2 rounded-full bg-foreground px-5 py-2.5 text-sm font-medium text-background shadow-sm transition hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-400"
      >
        Watch the storm replay
        <span aria-hidden="true" className="transition group-hover:translate-x-0.5">
          →
        </span>
      </Link>
      <p className="text-xs text-muted">{featured.title}</p>
      <ApiStatus />
    </main>
  );
}
