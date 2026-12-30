"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { type AirportEvent, EVENT_LABELS, readableReason } from "@/lib/live/faa";
import { mergeAreas } from "@/lib/live/merge";
import { endsAtLabel, type NormalTable, normalAt, normalSentence } from "@/lib/live/normal";
import { PAGE_WIDTH } from "@/lib/ui/widths";
import { rgb, STATUS_ICON, STATUS_RGB } from "./status";
import { lastUpdate, useAircraftStream } from "./use-aircraft-stream";
import { useLiveFeed } from "./use-live-feed";

// The map uses WebGL, which only exists in the browser.
const LiveMap = dynamic(() => import("./live-map").then((m) => m.LiveMap), { ssr: false });

type Focus = { lat: number; lon: number; code?: string; nonce: number };

/** The map key: what each airport marker means (shape and colour, never colour alone). */
const KEY: { kind: AirportEvent["kind"]; label: string }[] = [
  { kind: "ground_stop", label: "Ground stop" },
  { kind: "ground_delay", label: "Ground delay program" },
  { kind: "departure_delay", label: "Delays" },
];

interface AirportsResponse {
  fetchedAt: string;
  events: AirportEvent[];
}

const clock = (ms: number | string) =>
  new Date(ms).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });

function minutes(m: number | null): string | null {
  if (m === null) return null;
  if (m < 60) return `${Math.round(m)} min`;
  const h = Math.floor(m / 60);
  const rest = Math.round(m % 60);
  return rest ? `${h} hr ${rest} min` : `${h} hr`;
}

interface LiveViewProps {
  /** Airports that have their own page on the site. */
  airportPages: string[];
  /** What's normal at each busy airport, by weekday and hour. */
  normals: NormalTable;
}

export function LiveView({ airportPages, normals }: LiveViewProps) {
  const aircraft = useAircraftStream(90_000);
  // "Live" only while the newest aircraft data is recent; the feed refreshes every 90 s,
  // so 4 minutes without anything new means it has paused.
  // Starts at 0 (the time can't be read while the page is pre-built) and is set on mount.
  const [nowMs, setNowMs] = useState(0);
  useEffect(() => {
    setNowMs(Date.now());
    const id = setInterval(() => setNowMs(Date.now()), 15_000);
    return () => clearInterval(id);
  }, []);
  const updatedAt = lastUpdate(aircraft.areas);
  const fresh = updatedAt !== null && nowMs - updatedAt < 4 * 60_000;
  const stale = !fresh && aircraft.status !== "loading";
  // Remembered separately: once stale areas are dropped, `updatedAt` is gone too.
  const [lastSeen, setLastSeen] = useState<number | null>(null);
  useEffect(() => {
    if (updatedAt !== null) setLastSeen(updatedAt);
  }, [updatedAt]);
  const updatedLabel = lastSeen ? clock(lastSeen) : null;
  const airports = useLiveFeed<AirportsResponse>("/api/live/airports", 60_000);
  const planes = useMemo(() => mergeAreas(aircraft.areas.values()), [aircraft.areas]);
  const newest = Math.max(0, ...[...aircraft.areas.values()].map((a) => a.fetchedAt));
  const [focus, setFocus] = useState<Focus | null>(null);
  const mapRef = useRef<HTMLElement>(null);
  // Announced to screen readers when the map moves to an airport.
  const [announcement, setAnnouncement] = useState("");
  const focusAirport = useCallback(
    (code: string) => {
      const event = airports.data?.events.find((e) => e.code === code);
      if (!event) return;
      setFocus({ lat: event.lat, lon: event.lon, code, nonce: Date.now() });
      setAnnouncement(`Map zoomed to ${code}${event.name ? `, ${event.name}` : ""}.`);
    },
    [airports.data],
  );
  /** From the list below the map: bring the map back into view, then zoom. */
  const showOnMap = (code: string) => {
    const map = mapRef.current;
    if (map && map.getBoundingClientRect().top < 0) {
      map.scrollIntoView({ behavior: "smooth", block: "center" });
    }
    focusAirport(code);
  };
  const events = airports.data?.events ?? [];
  const affected = new Set(events.map((e) => e.code)).size;

  return (
    <main id="main" tabIndex={-1} className="flex-1 bg-[#060a14] text-slate-100">
      <div className={`mx-auto w-full pt-3 pb-20 ${PAGE_WIDTH.full}`}>
        {/* One compact line, so the map gets as much of the screen as possible. */}
        <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
          <h1 className="flex items-center gap-3 text-xl font-semibold tracking-tight sm:text-2xl">
            <span className="flex items-center gap-2 text-xs font-medium uppercase tracking-[0.2em] text-sky-300/80">
              <span className="relative flex size-2" aria-hidden="true">
                {!stale && (
                  <span className="absolute inline-flex size-full animate-ping rounded-full bg-emerald-400 opacity-60 motion-reduce:animate-none" />
                )}
                <span
                  className={`relative inline-flex size-2 rounded-full ${stale ? "bg-amber-400" : "bg-emerald-400"}`}
                />
              </span>
              {stale ? "Paused" : "Live"}
            </span>
            US airspace right now
          </h1>
          <p className="text-sm text-slate-400" aria-live="polite">
            {planes.length
              ? `${planes.length.toLocaleString("en-US")} airliners in the air`
              : stale
                ? "No recent aircraft data"
                : "Airliners loading"}
            {stale && updatedLabel && ` (last update ${updatedLabel})`}
            {" · "}
            {airports.data ? (
              affected ? (
                <a href="#right-now" className="text-slate-200 underline-offset-4 hover:underline">
                  {affected} {affected === 1 ? "airport" : "airports"} with FAA delays ↓
                </a>
              ) : (
                "No FAA ground stops or delay programs"
              )
            ) : (
              "Airport status loading"
            )}
          </p>
        </div>

        <section
          ref={mapRef}
          aria-label="Map of aircraft and airport delays"
          // As wide as the page, but never taller than the screen below the header.
          className="relative mt-3 h-[min(calc(100svh-10rem),calc((100vw-2rem)*0.66))] min-h-56 overflow-hidden rounded-2xl border border-white/10 bg-[#070c18] sm:h-[min(calc(100svh-10rem),calc((min(100vw,1600px)-3rem)*0.66))]"
        >
          <LiveMap planes={planes} events={events} focus={focus} onAirportClick={focusAirport} />
          <p className="sr-only" aria-live="polite">
            {announcement}
          </p>
          {/* Wider screens: today's events on the map itself, so the story is visible
              without scrolling to the cards below. */}
          {events.length > 0 && (
            <div className="pointer-events-none absolute bottom-3 left-3 hidden max-w-xs rounded-xl border border-white/10 bg-slate-950/85 p-2 backdrop-blur sm:block">
              <p className="px-2 pt-1 pb-1.5 text-[11px] font-medium uppercase tracking-[0.18em] text-sky-300/80">
                Right now
              </p>
              <ul>
                {events.slice(0, 5).map((e) => (
                  <li key={`${e.code}-${e.kind}`}>
                    <button
                      type="button"
                      onClick={() => focusAirport(e.code)}
                      className="pointer-events-auto flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-xs transition hover:bg-white/5"
                    >
                      <span aria-hidden="true" style={{ color: rgb(STATUS_RGB[e.kind]) }}>
                        {STATUS_ICON[e.kind]}
                      </span>
                      <span className="font-medium text-slate-100">{e.code}</span>
                      <span className="truncate text-slate-400">{EVENT_LABELS[e.kind]}</span>
                    </button>
                  </li>
                ))}
              </ul>
              {events.length > 5 && (
                <a
                  href="#right-now"
                  className="pointer-events-auto block px-2 pt-1 text-xs text-sky-300 underline-offset-4 hover:underline"
                >
                  {events.length - 5} more below ↓
                </a>
              )}
            </div>
          )}
          {(aircraft.status !== "live" || stale) && (
            <p className="pointer-events-none absolute inset-x-0 top-3 text-center text-xs text-slate-400">
              {aircraft.status === "loading"
                ? "Gathering live aircraft, busiest areas first…"
                : aircraft.status === "paused"
                  ? "The free aircraft feed asked us to slow down, so live aircraft are paused for a few minutes. Airport status still updates."
                  : aircraft.status === "unavailable"
                    ? "Live aircraft are unavailable right now. Trying again in a few minutes."
                    : `No new aircraft data since ${updatedLabel ?? "a few minutes ago"}. Trying again in a few minutes.`}
            </p>
          )}
        </section>
        {/* Key and credits sit under the map, so they never cover planes or each other. */}
        <div className="mt-2 flex flex-wrap items-center justify-between gap-x-6 gap-y-1 px-1 text-xs text-slate-400">
          <ul aria-label="Map key" className="flex flex-wrap gap-x-4 gap-y-0.5">
            {KEY.map(({ kind, label }) => (
              <li key={kind} className="flex items-center gap-1.5">
                <span aria-hidden="true" style={{ color: rgb(STATUS_RGB[kind]) }}>
                  {STATUS_ICON[kind]}
                </span>
                {label}
              </li>
            ))}
          </ul>
          <p className="text-slate-400">
            Aircraft:{" "}
            <a href="https://adsb.fi" className="underline underline-offset-2 hover:text-slate-300">
              adsb.fi
            </a>{" "}
            · Airport status:{" "}
            <a
              href="https://nasstatus.faa.gov"
              className="underline underline-offset-2 hover:text-slate-300"
            >
              FAA
            </a>
          </p>
        </div>

        <section id="right-now" aria-label="Airport delays right now" className="mt-8 scroll-mt-4">
          <h2 className="text-sm font-medium uppercase tracking-[0.18em] text-sky-300/80">
            Right now
          </h2>
          {airports.error && !airports.data && (
            <p className="mt-3 text-sm text-slate-400">
              FAA airport status is unavailable right now. Trying again in a few minutes.
            </p>
          )}
          {/* A failed refresh keeps the last status, but says how old it is. */}
          {airports.error && airports.data && (
            <p className="mt-3 text-sm text-amber-200">
              Couldn't refresh FAA status. Showing status from {clock(airports.data.fetchedAt)}.
            </p>
          )}
          {airports.data && events.length === 0 && (
            <p className="mt-3 text-sm leading-relaxed text-slate-400">
              No ground stops, delay programs or general delays reported by the FAA. Flights are
              running normally across the US.
            </p>
          )}
          {/* Cards side by side, wrapping onto more rows on bad days. */}
          <ul className="mt-3 grid gap-3 [grid-template-columns:repeat(auto-fill,minmax(17rem,1fr))]">
            {events.map((e) => {
              const avg = minutes(e.avgDelayMin);
              const max = minutes(e.maxDelayMin);
              const normal = normalAt(normals, e.code, new Date());
              return (
                <li
                  key={`${e.code}-${e.kind}`}
                  className="flex flex-col rounded-xl border border-white/10 bg-white/[0.03] p-4 text-sm"
                >
                  {/* The status colour goes on the icon; the words stay in readable text. */}
                  <p className="flex items-center gap-2 text-xs font-medium text-slate-200">
                    <span aria-hidden="true" style={{ color: rgb(STATUS_RGB[e.kind]) }}>
                      {STATUS_ICON[e.kind]}
                    </span>
                    {EVENT_LABELS[e.kind]}
                  </p>
                  <p className="mt-1 font-medium">
                    {airportPages.includes(e.code) ? (
                      <Link
                        href={`/airports/${e.code}`}
                        className="underline-offset-4 hover:underline"
                      >
                        {e.code}
                      </Link>
                    ) : (
                      e.code
                    )}{" "}
                    <span className="font-normal text-slate-400">{e.name}</span>
                  </p>
                  <p className="mt-1 text-xs leading-relaxed text-slate-400">
                    {[
                      readableReason(e.reason) && `Because of ${readableReason(e.reason)}`,
                      avg && `average ${avg}${max ? `, up to ${max}` : ""}`,
                      e.endsAt && `until ${endsAtLabel(e.endsAt, normals[e.code]?.tz, new Date())}`,
                    ]
                      .filter(Boolean)
                      .join(" · ")
                      .replace(/^./, (c) => c.toUpperCase())}
                  </p>
                  {/* Every card has this line, so they keep the same shape. */}
                  <p className="mt-2 border-t border-white/10 pt-2 text-xs leading-relaxed text-slate-300">
                    {normal
                      ? normalSentence(e.code, normal)
                      : "No 2026 history for this airport to compare with."}
                  </p>
                  <button
                    type="button"
                    onClick={() => showOnMap(e.code)}
                    className="mt-auto self-start pt-3 text-xs text-sky-300 underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-sky-300"
                  >
                    Show on map
                  </button>
                </li>
              );
            })}
          </ul>
          <p className="mt-4 max-w-3xl text-xs leading-relaxed text-slate-400">
            {newest > 0 && `Aircraft as of ${clock(newest)}. `}
            {airports.data && `Airport status as of ${clock(airports.data.fetchedAt)}. `}
            "As of" times are in your time zone; end times are each airport's local time. Airport
            closure notices are left out: most are curfews or limits on private planes, not airline
            disruptions.
          </p>
        </section>
      </div>
    </main>
  );
}
