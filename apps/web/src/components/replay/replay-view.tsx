"use client";

import dynamic from "next/dynamic";
import type React from "react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { causeSentence } from "@/lib/replay/days";
import { loadReplayDay } from "@/lib/replay/load";
import {
  buildModel,
  chainDetail,
  progress,
  type ReplayModel,
  rippleTotals,
  topAirportsHit,
} from "@/lib/replay/model";
import type { ReplayDay, ReplayDayInfo } from "@/lib/replay/types";
import { ChainPanel } from "./chain-panel";
import { DayPicker } from "./day-picker";
import { ImpactList } from "./impact-list";
import { Legend } from "./legend";
import { Timeline } from "./timeline";
import { usePlayback } from "./use-playback";

// The map uses WebGL, which only exists in the browser.
const ReplayMap = dynamic(() => import("./replay-map").then((m) => m.ReplayMap), {
  ssr: false,
});

const percent = (share: number) => `${Math.round(share * 100)}%`;
const number = (n: number) => Math.round(n).toLocaleString("en-US");

function timeZoneLabel(day: ReplayDay): string {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: day.time_zone,
    timeZoneName: "short",
  }).formatToParts(new Date(day.t0_utc));
  return parts.find((p) => p.type === "timeZoneName")?.value ?? "";
}

interface ReplayViewProps {
  info: ReplayDayInfo;
  days: ReplayDayInfo[];
}

export function ReplayView({ info, days }: ReplayViewProps) {
  const { date, title } = info;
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

  const model = useMemo(() => (day ? buildModel(day) : null), [day]);

  return (
    <main className="relative flex-1 overflow-hidden bg-[#060a14] text-slate-100">
      {/* Lined up with the site menu above. */}
      <header className="pointer-events-none absolute inset-x-0 top-0 px-4 pt-1 sm:px-6">
        <div className="flex items-center gap-3">
          <p className="text-xs font-medium uppercase tracking-[0.2em] text-sky-300/80">
            Delay Replay
          </p>
          <DayPicker current={date} days={days} />
        </div>
        <h1 className="mt-2 text-xl font-semibold tracking-tight text-balance sm:text-3xl">
          {title}
        </h1>
        {day && (
          <p className="mt-2 max-w-xl text-sm leading-relaxed text-slate-400 [@media(max-height:500px)]:hidden">
            <Num>{percent(day.summary.source_late_share)}</Num> of {day.source_airport} departures
            left late and <Num>{percent(day.summary.source_cancel_share)}</Num> were cancelled.
            Planes carried <Num>{number(day.summary.spread_min)} minutes</Num> of that delay to{" "}
            <Num>{number(day.summary.spread_airports)} other airports</Num>.
          </p>
        )}
        <p className="mt-1 max-w-xl text-xs leading-relaxed text-slate-500 [@media(max-height:500px)]:hidden max-sm:hidden">
          {causeSentence(info)}
        </p>
      </header>

      {model && day && <Player model={model} day={day} />}

      {!day && !error && (
        <p className="absolute inset-0 grid place-items-center text-sm text-slate-400">
          Loading 20,000+ flights…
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

function Player({ model, day }: { model: ReplayModel; day: ReplayDay }) {
  const playback = usePlayback(model.start, model.end);
  const { time } = playback;
  const [selectedFlight, setSelectedFlight] = useState<number | null>(null);
  const detail = useMemo(
    () => (selectedFlight === null ? null : chainDetail(model, selectedFlight)),
    [model, selectedFlight],
  );
  const closePanel = useCallback(() => setSelectedFlight(null), []);

  const stats = useMemo(() => {
    let airborne = 0;
    for (const f of model.flights) if (progress(f, time) !== null) airborne++;
    return { airborne, ...rippleTotals(model, time), top: topAirportsHit(model, time) };
  }, [model, time]);

  return (
    <>
      <ReplayMap
        model={model}
        time={time}
        selected={detail ? detail.legs.map((l) => l.index) : null}
        onSelect={setSelectedFlight}
      />
      {!detail && (
        // Phones: below the map, when there's room. The key needs less room
        // than the list, so short screens keep the key and drop the list.
        <div className="pointer-events-none absolute inset-x-4 top-[26rem] space-y-5 sm:hidden [@media(max-height:799px)]:hidden">
          <Legend sourceAirport={day.source_airport} />
          <div className="[@media(max-height:919px)]:hidden">
            <ImpactList sourceAirport={day.source_airport} airports={stats.top.slice(0, 3)} />
          </div>
        </div>
      )}
      {!detail && (
        // Tablets held upright: side by side, between the map and the controls.
        <div className="pointer-events-none absolute inset-x-6 bottom-52 hidden grid-cols-2 gap-10 sm:portrait:grid">
          <Legend sourceAirport={day.source_airport} />
          <ImpactList sourceAirport={day.source_airport} airports={stats.top.slice(0, 3)} />
        </div>
      )}
      {!detail && (
        <div className="pointer-events-none absolute top-8 right-6 hidden space-y-6 lg:landscape:block">
          <Legend sourceAirport={day.source_airport} />
          <ImpactList sourceAirport={day.source_airport} airports={stats.top} />
        </div>
      )}
      {!detail && (
        // Desktop: the hint and numbers sit in the left column, opposite the key, so the
        // map can sit centred between them.
        <div className="pointer-events-none absolute bottom-36 left-6 hidden w-60 space-y-6 lg:landscape:block [@media(max-height:500px)]:!hidden">
          <SelectHint />
          <dl className="space-y-4">
            <Stats day={day} stats={stats} />
          </dl>
        </div>
      )}
      {detail && (
        <ChainPanel detail={detail} timeZoneLabel={timeZoneLabel(day)} onClose={closePanel} />
      )}

      <section
        aria-label="Replay controls"
        className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-[#060a14] via-[#060a14]/95 to-transparent px-4 pt-10 pb-6 sm:px-6"
      >
        <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between [@media(max-height:500px)]:hidden">
          <dl className="grid grid-cols-3 gap-4 text-sm sm:max-w-xl lg:landscape:hidden">
            <Stats day={day} stats={stats} />
          </dl>
          {!detail && <SelectHint className="lg:landscape:hidden" />}
        </div>
        <Timeline
          start={model.start}
          end={model.end}
          time={time}
          playing={playback.playing}
          speed={playback.speed}
          timeZoneLabel={timeZoneLabel(day)}
          onToggle={playback.toggle}
          onSeek={playback.seek}
          onSpeed={playback.setSpeed}
        />
      </section>
    </>
  );
}

function Num({ children }: { children: React.ReactNode }) {
  return <span className="font-medium text-slate-100">{children}</span>;
}

/** Tells visitors the map is clickable: selecting a plane opens its delay chain. */
function SelectHint({ className = "" }: { className?: string }) {
  return (
    <p
      className={`pointer-events-none flex items-center gap-2 text-xs text-slate-300 sm:text-sm ${className}`}
    >
      <span
        aria-hidden
        className="size-2 shrink-0 rounded-full bg-sky-300 shadow-[0_0_8px_rgba(125,211,252,0.8)]"
      />
      <span>
        <span className="pointer-coarse:hidden">Click</span>
        <span className="hidden pointer-coarse:inline">Tap</span> a plane or trail to follow its
        delay
      </span>
    </p>
  );
}

function Stats({
  day,
  stats,
}: {
  day: ReplayDay;
  stats: { airborne: number; minutes: number; airports: number };
}) {
  return (
    <>
      <Stat label="In the air" value={number(stats.airborne)} />
      <Stat
        label={`Delay passed on from ${day.source_airport}`}
        value={`${number(stats.minutes)} min`}
      />
      <Stat label="Airports reached" value={number(stats.airports)} />
    </>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-[11px] leading-tight text-slate-400">{label}</dt>
      <dd className="mt-0.5 font-mono text-base tabular-nums text-slate-50 sm:text-lg">{value}</dd>
    </div>
  );
}
