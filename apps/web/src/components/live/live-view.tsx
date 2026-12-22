"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useCallback, useMemo, useRef, useState } from "react";
import { type AirportEvent, EVENT_LABELS, readableReason } from "@/lib/live/faa";
import { mergeAreas } from "@/lib/live/merge";
import { type NormalTable, normalAt, normalSentence } from "@/lib/live/normal";
import { rgb, STATUS_ICON, STATUS_RGB } from "./status";
import { useAircraftStream } from "./use-aircraft-stream";
import { useLiveFeed } from "./use-live-feed";

// The map uses WebGL, which only exists in the browser.
const LiveMap = dynamic(() => import("./live-map").then((m) => m.LiveMap), { ssr: false });

type Focus = { lat: number; lon: number; nonce: number };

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
  const airports = useLiveFeed<AirportsResponse>("/api/live/airports", 60_000);
  const planes = useMemo(() => mergeAreas(aircraft.areas.values()), [aircraft.areas]);
  const newest = Math.max(0, ...[...aircraft.areas.values()].map((a) => a.fetchedAt));
  const [focus, setFocus] = useState<Focus | null>(null);
  const mapRef = useRef<HTMLElement>(null);
  const focusAirport = useCallback(
    (code: string) => {
      const event = airports.data?.events.find((e) => e.code === code);
      if (event) setFocus({ lat: event.lat, lon: event.lon, nonce: Date.now() });
    },
    [airports.data],
  );
  /** From the list: bring the map into view (on phones it's above), then zoom. */
  const showOnMap = (code: string) => {
    const map = mapRef.current;
    if (map && map.getBoundingClientRect().top < 0) {
      map.scrollIntoView({ behavior: "smooth", block: "start" });
    }
    focusAirport(code);
  };
  const events = airports.data?.events ?? [];
  const affected = new Set(events.map((e) => e.code)).size;

  return (
    <main className="flex-1 bg-[#060a14] text-slate-100">
      <div className="mx-auto w-full max-w-6xl px-6 pt-6 pb-20">
        <p className="flex items-center gap-2 text-xs font-medium uppercase tracking-[0.2em] text-sky-300/80">
          <span className="relative flex size-2" aria-hidden="true">
            <span className="absolute inline-flex size-full animate-ping rounded-full bg-emerald-400 opacity-60 motion-reduce:animate-none" />
            <span className="relative inline-flex size-2 rounded-full bg-emerald-400" />
          </span>
          Live
        </p>
        <h1 className="mt-2 text-3xl font-semibold tracking-tight">US airspace right now</h1>
        <p className="mt-2 text-sm text-slate-400" aria-live="polite">
          {planes.length
            ? `${planes.length.toLocaleString("en-US")} airliners in the air`
            : "Airliners loading"}
          {" · "}
          {airports.data
            ? affected
              ? `${affected} ${affected === 1 ? "airport" : "airports"} with FAA delays`
              : "No FAA ground stops or delay programs"
            : "Airport status loading"}
        </p>

        <div className="mt-6 grid gap-6 lg:grid-cols-[1fr_20rem]">
          <section
            ref={mapRef}
            aria-label="Map of aircraft and airport delays"
            className="relative aspect-[975/640] overflow-hidden rounded-2xl border border-white/10 bg-[#070c18]"
          >
            <LiveMap planes={planes} events={events} focus={focus} onAirportClick={focusAirport} />
            {aircraft.status !== "live" && (
              <p className="absolute inset-x-0 bottom-4 text-center text-xs text-slate-400">
                {aircraft.status === "loading"
                  ? "Gathering live aircraft, busiest areas first…"
                  : "Live aircraft are paused. Airport status still updates."}
              </p>
            )}
            <p className="absolute right-3 bottom-2 text-[10px] text-slate-500">
              Aircraft:{" "}
              <a
                href="https://adsb.fi"
                className="underline underline-offset-2 hover:text-slate-300"
              >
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
          </section>

          <aside aria-label="Airport delays right now" className="space-y-4">
            <h2 className="text-sm font-medium uppercase tracking-[0.18em] text-sky-300/80">
              Right now
            </h2>
            {airports.error && !airports.data && (
              <p className="text-sm text-slate-400">FAA airport status is unavailable right now.</p>
            )}
            {airports.data && events.length === 0 && (
              <p className="text-sm leading-relaxed text-slate-400">
                No ground stops, delay programs or general delays reported by the FAA. Flights are
                running normally across the US.
              </p>
            )}
            <ul className="space-y-2">
              {events.map((e) => {
                const avg = minutes(e.avgDelayMin);
                const max = minutes(e.maxDelayMin);
                return (
                  <li
                    key={`${e.code}-${e.kind}`}
                    className="rounded-xl border border-white/10 bg-white/[0.03] p-3 text-sm"
                  >
                    <p
                      className="flex items-center gap-2 text-xs font-medium"
                      style={{ color: rgb(STATUS_RGB[e.kind]) }}
                    >
                      <span aria-hidden="true">{STATUS_ICON[e.kind]}</span>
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
                        e.endsAt && `until ${clock(e.endsAt)}`,
                      ]
                        .filter(Boolean)
                        .join(" · ")
                        .replace(/^./, (c) => c.toUpperCase())}
                    </p>
                    {(() => {
                      const normal = normalAt(normals, e.code, new Date());
                      return normal ? (
                        <p className="mt-2 border-t border-white/10 pt-2 text-xs leading-relaxed text-slate-300">
                          {normalSentence(e.code, normal)}
                        </p>
                      ) : null;
                    })()}
                    <button
                      type="button"
                      onClick={() => showOnMap(e.code)}
                      className="mt-2 text-xs text-sky-300 underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-sky-300"
                    >
                      Show on map
                    </button>
                  </li>
                );
              })}
            </ul>
            <p className="text-xs leading-relaxed text-slate-500">
              {newest > 0 && `Aircraft as of ${clock(newest)}. `}
              {airports.data && `Airport status as of ${clock(airports.data.fetchedAt)}. `}
              Times are in your time zone. Airport closure notices are left out: most are curfews or
              limits on private planes, not airline disruptions.
            </p>
          </aside>
        </div>
      </div>
    </main>
  );
}
