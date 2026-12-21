"use client";

import dynamic from "next/dynamic";
import { useEffect, useMemo, useState } from "react";
import { mapAirports } from "@/lib/replay/airports";
import { loadReplayDay } from "@/lib/replay/load";
import type { ReplayDay } from "@/lib/replay/types";

// The map uses WebGL, which only exists in the browser.
const ReplayMap = dynamic(() => import("./replay-map").then((m) => m.ReplayMap), {
  ssr: false,
});

const percent = (share: number) => `${Math.round(share * 100)}%`;
const number = (n: number) => n.toLocaleString("en-US");

interface ReplayViewProps {
  date: string;
  title: string;
}

export function ReplayView({ date, title }: ReplayViewProps) {
  const [day, setDay] = useState<ReplayDay | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    loadReplayDay(date, controller.signal)
      .then(setDay)
      .catch((err: unknown) => {
        if (!controller.signal.aborted) {
          setError(err instanceof Error ? err.message : "Could not load replay data");
        }
      });
    return () => controller.abort();
  }, [date]);

  const airports = useMemo(() => (day ? mapAirports(day) : []), [day]);

  return (
    <main className="relative flex-1 overflow-hidden bg-[#060a14] text-slate-100">
      {day && <ReplayMap airports={airports} />}

      <header className="pointer-events-none absolute inset-x-0 top-0 p-6 sm:p-8">
        <p className="text-xs font-medium uppercase tracking-[0.2em] text-sky-300/80">
          Storm Day Replay
        </p>
        <h1 className="mt-2 text-2xl font-semibold tracking-tight sm:text-3xl">{title}</h1>
        {day && (
          <p className="mt-2 max-w-xl text-sm text-slate-400">
            {percent(day.summary.source_late_share)} of {day.source_airport} departures left late
            and {percent(day.summary.source_cancel_share)} were cancelled. Planes carried{" "}
            {number(day.summary.spread_min)} minutes of that delay to{" "}
            {number(day.summary.spread_airports)} other airports.
          </p>
        )}
      </header>

      {!day && !error && (
        <p className="absolute inset-0 grid place-items-center text-sm text-slate-400">
          Loading {number(20000)}+ flights…
        </p>
      )}
      {error && (
        <p role="alert" className="absolute inset-0 grid place-items-center text-sm text-rose-300">
          {error}
        </p>
      )}
    </main>
  );
}
