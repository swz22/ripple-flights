"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import type React from "react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { usePrefersReducedMotion } from "@/components/map/us-base";
import { causeSentence } from "@/lib/replay/days";
import { loadReplayDay } from "@/lib/replay/load";
import {
  biggestChainThrough,
  buildModel,
  chainDetail,
  progress,
  type ReplayModel,
  rippleTotals,
  storyStart,
  topAirportsHit,
} from "@/lib/replay/model";
import type { ReplayDay, ReplayDayInfo } from "@/lib/replay/types";
import { CauseBar } from "./cause-bar";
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
  const { date, title, place } = info;
  // "Dallas/Fort Worth, June 7, 2026" -> the date, shown on its own line on desktop.
  const dateText = title.startsWith(`${place}, `) ? title.slice(place.length + 2) : null;
  const [day, setDay] = useState<ReplayDay | null>(null);
  const [failed, setFailed] = useState(false);
  // Bumped by "Try again" to re-run the load.
  const [attempt, setAttempt] = useState(0);

  // biome-ignore lint/correctness/useExhaustiveDependencies: `attempt` re-runs the load on retry
  useEffect(() => {
    const controller = new AbortController();
    setFailed(false);
    loadReplayDay(date, controller.signal)
      .then(setDay)
      .catch((err: unknown) => {
        if (controller.signal.aborted) return;
        // The details are for developers; visitors get a plain message and a way forward.
        console.error(err);
        setFailed(true);
      });
    return () => controller.abort();
  }, [date, attempt]);

  const model = useMemo(() => (day ? buildModel(day) : null), [day]);

  return (
    <main
      id="main"
      tabIndex={-1}
      className="relative flex-1 overflow-hidden bg-[#060a14] text-slate-100"
    >
      {/* Lined up with the site menu above. Desktop: the left column, beside the map. */}
      <header className="pointer-events-none absolute inset-x-0 top-0 px-4 pt-1 sm:px-6 desk:right-auto desk:w-[17.5rem] desk:pr-0">
        <div className="flex items-center gap-3">
          <p className="text-xs font-medium uppercase tracking-[0.2em] text-sky-300/80">
            Delay Replay
          </p>
          <DayPicker current={date} days={days} />
        </div>
        <h1 className="mt-2 text-xl font-semibold tracking-tight text-balance sm:text-3xl desk:mt-4 desk:text-[1.75rem] desk:leading-[1.15]">
          {dateText ? (
            <>
              {place}
              <span className="desk:hidden">, </span>
              <span className="desk:mt-1 desk:block desk:text-slate-400">{dateText}</span>
            </>
          ) : (
            title
          )}
        </h1>
        {day && (
          <p className="mt-2 max-w-xl text-sm leading-relaxed text-slate-400 desk:mt-4 [@media(max-height:500px)]:hidden">
            <Num>{percent(day.summary.source_late_share)}</Num> of {day.source_airport} departures
            left late and <Num>{percent(day.summary.source_cancel_share)}</Num> were cancelled.
            Planes carried <Num>{number(day.summary.spread_min)} minutes</Num> of that delay to{" "}
            <Num>{number(day.summary.spread_airports)} other airports</Num>.
          </p>
        )}
        <p className="mt-1 max-w-xl text-xs leading-relaxed text-slate-400 desk:hidden [@media(max-height:500px)]:hidden max-sm:hidden">
          {causeSentence(info)}
        </p>
        {/* Tall desktops: the same split as a bar, which reads faster in a narrow column. */}
        {/* Below 760px tall the left column is short on room, so the bar steps aside. */}
        <div className="mt-5 hidden desk:block [@media(max-height:759px)]:!hidden">
          <CauseBar day={info} />
        </div>
      </header>

      {model && day && <Player model={model} day={day} />}

      {!day && !failed && (
        <p className="absolute inset-0 grid place-items-center text-sm text-slate-400">
          Loading 20,000+ flights…
        </p>
      )}
      {failed && (
        <div className="absolute inset-0 grid place-items-center px-6">
          <div role="alert" className="max-w-sm text-center">
            <p className="font-medium">This day's flights didn't load.</p>
            <p className="mt-1 text-sm text-slate-400">
              It's usually a brief network problem. Try again, or watch another day.
            </p>
            <button
              type="button"
              onClick={() => setAttempt((a) => a + 1)}
              className="mt-5 rounded-full bg-sky-300 px-5 py-2.5 text-sm font-medium text-slate-950 transition hover:bg-sky-200"
            >
              Try again
            </button>
            <ul className="mt-6 space-y-1 text-sm">
              {days
                .filter((d) => d.date !== date)
                .map((d) => (
                  <li key={d.date}>
                    <Link
                      href={`/replay/${d.date}`}
                      className="text-slate-300 underline-offset-4 hover:text-slate-100 hover:underline"
                    >
                      {d.title}
                    </Link>
                  </li>
                ))}
            </ul>
          </div>
        </div>
      )}
    </main>
  );
}

function Player({ model, day }: { model: ReplayModel; day: ReplayDay }) {
  // Open at the start of the day, playing, and fast-forward through the quiet hours to
  // just before the delays spread, so visitors see the whole day but reach the story in
  // a couple of seconds. With reduced motion, wait at that moment for them to press play.
  const reducedMotion = usePrefersReducedMotion();
  const storyAt = useMemo(() => storyStart(model), [model]);
  const playback = usePlayback(model.start, model.end, {
    begin: reducedMotion ? storyAt : model.start,
    autoplay: !reducedMotion,
    cruiseUntil: reducedMotion || storyAt <= model.start ? undefined : storyAt,
  });
  const { time } = playback;
  const [selectedFlight, setSelectedFlight] = useState<number | null>(null);
  const detail = useMemo(
    () => (selectedFlight === null ? null : chainDetail(model, selectedFlight)),
    [model, selectedFlight],
  );
  const closePanel = useCallback(() => setSelectedFlight(null), []);

  // Space plays and pauses from anywhere on the page, except where Space already means
  // something (buttons, links, text fields, the day menu).
  const { toggle } = playback;
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== " " || e.repeat || e.metaKey || e.ctrlKey || e.altKey) return;
      const t = e.target as HTMLElement | null;
      const isSlider = t instanceof HTMLInputElement && t.type === "range";
      if (!isSlider && t?.closest("button, a, input, textarea, select, summary, [contenteditable]"))
        return;
      e.preventDefault();
      toggle();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [toggle]);
  // "Hit hardest" rows open the biggest chain through that airport: a way into the
  // chains that doesn't need a mouse.
  // Which "Hit hardest" row opened the panel, so it can offer the next airport.
  const [via, setVia] = useState<number | null>(null);
  const openThrough = useCallback(
    (airport: number) => {
      setVia(airport);
      setSelectedFlight(biggestChainThrough(model, airport, time));
    },
    [model, time],
  );
  const selectFromMap = useCallback((flight: number | null) => {
    setVia(null);
    setSelectedFlight(flight);
  }, []);

  const stats = useMemo(() => {
    let airborne = 0;
    for (const f of model.flights) if (progress(f, time) !== null) airborne++;
    return { airborne, ...rippleTotals(model, time), top: topAirportsHit(model, time) };
  }, [model, time]);

  // Opened from "Hit hardest": the next airport down the list, if any.
  const viaPos = via === null ? -1 : stats.top.findIndex((a) => a.index === via);
  const nextAirport = viaPos >= 0 ? stats.top[viaPos + 1] : undefined;

  return (
    <>
      <ReplayMap
        model={model}
        time={time}
        selected={detail ? detail.legs.map((l) => l.index) : null}
        onSelect={selectFromMap}
      />
      {!detail && (
        // Phones: below the map, when there's room. The key needs less room
        // than the list, so short screens keep the key and drop the list.
        <div className="pointer-events-none absolute inset-x-4 top-[26rem] space-y-5 sm:hidden [@media(max-height:799px)]:hidden">
          <Legend sourceAirport={day.source_airport} compact />
          <div className="[@media(max-height:919px)]:hidden">
            <ImpactList
              sourceAirport={day.source_airport}
              airports={stats.top.slice(0, 3)}
              onOpen={openThrough}
            />
          </div>
        </div>
      )}
      {!detail && (
        // Tablets held upright: side by side, between the map and the controls.
        <div className="pointer-events-none absolute inset-x-6 bottom-52 hidden grid-cols-2 gap-10 sm:portrait:grid">
          <Legend sourceAirport={day.source_airport} compact />
          <ImpactList
            sourceAirport={day.source_airport}
            airports={stats.top.slice(0, 3)}
            onOpen={openThrough}
          />
        </div>
      )}
      {!detail && (
        <div className="pointer-events-none absolute top-8 right-6 hidden w-60 space-y-6 lg:landscape:block desk:top-[0.5625rem]">
          <h2 className="hidden text-[11px] font-medium uppercase tracking-[0.18em] text-sky-300/80 desk:block">
            Map key
          </h2>
          <Legend sourceAirport={day.source_airport} />
          <ImpactList
            sourceAirport={day.source_airport}
            airports={stats.top}
            onOpen={openThrough}
          />
          {/* Tall desktops: here, beside the key, leaving the left column for the story. */}
          <div className="hidden w-56 desk:block">
            <SelectHint />
          </div>
        </div>
      )}
      {!detail && (
        // Desktop: the hint and numbers sit in the left column, opposite the key, so the
        // map can sit centred between them.
        <div className="pointer-events-none absolute bottom-36 left-6 hidden w-64 space-y-6 lg:landscape:block [@media(max-height:500px)]:!hidden">
          <div className="desk:hidden">
            <SelectHint />
          </div>
          <div>
            <h2 className="text-[11px] font-medium uppercase tracking-[0.18em] text-sky-300/80">
              The ripple so far
            </h2>
            <dl className="mt-2 space-y-1.5">
              <StatRow label="Planes in the air" value={number(stats.airborne)} />
              <StatRow
                label={`Delay passed on from ${day.source_airport}`}
                value={`${number(stats.minutes)} min`}
              />
              <StatRow label="Airports reached" value={number(stats.airports)} />
            </dl>
          </div>
        </div>
      )}
      {detail && (
        <ChainPanel
          detail={detail}
          replayAirport={day.source_airport}
          timeZoneLabel={timeZoneLabel(day)}
          onClose={closePanel}
          next={
            nextAirport && { code: nextAirport.code, onNext: () => openThrough(nextAirport.index) }
          }
          returnFocusTo={via === null ? undefined : day.airports.code[via]}
        />
      )}

      <section
        aria-label="Replay controls"
        className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-[#060a14] via-[#060a14]/95 to-transparent px-4 pt-10 pb-6 sm:px-6"
      >
        {/* On phones the chain panel sits over this row, so it steps aside while one is open. */}
        <div
          className={`mb-4 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between lg:landscape:hidden [@media(max-height:500px)]:hidden ${detail ? "max-sm:hidden" : ""}`}
        >
          <dl className="grid grid-cols-3 gap-4 text-sm sm:max-w-xl">
            <Stats day={day} stats={stats} />
          </dl>
          {/* Phones 700-919px tall (taller ones show the full list; shorter ones lack the room): "Hit hardest" in one line, so
              chains can be opened without hitting a 2px plane. */}
          {stats.top.length > 0 && (
            <p className="flex items-center gap-1.5 text-xs text-slate-400 sm:hidden [@media(max-height:699px)]:hidden [@media(min-height:920px)]:hidden">
              <span className="mr-1">Hit hardest:</span>
              {stats.top.slice(0, 3).map((a) => (
                <button
                  key={a.code}
                  type="button"
                  data-open-chain={a.code}
                  onClick={() => openThrough(a.index)}
                  aria-label={`${a.code} ${a.city}, ${a.minutes} minutes. Open the biggest delay chain through ${a.code}`}
                  className="rounded-full bg-white/[0.06] px-3 py-1.5 font-medium text-slate-200"
                >
                  {a.code}
                </button>
              ))}
            </p>
          )}
          {!detail && <SelectHint />}
        </div>
        <Timeline
          start={model.start}
          end={model.end}
          time={time}
          playing={playback.playing}
          speed={playback.speed}
          timeZoneLabel={timeZoneLabel(day)}
          cruising={playback.cruising}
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

/** A compact label-and-number row, styled like the "Hit hardest" list opposite. */
function StatRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-baseline justify-between gap-2 border-b border-white/5 pb-1.5 text-xs">
      <dt className="text-slate-400">{label}</dt>
      <dd className="font-mono text-sm tabular-nums text-slate-100">{value}</dd>
    </div>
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
