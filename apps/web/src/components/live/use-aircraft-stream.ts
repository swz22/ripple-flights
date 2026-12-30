"use client";

import { useEffect, useRef, useState } from "react";
import type { AircraftColumns } from "@/lib/live/aircraft";

/** Areas older than this are dropped rather than shown as live. */
const MAX_AREA_AGE_MS = 5 * 60_000;

export interface AreaData {
  fetchedAt: number;
  columns: AircraftColumns;
}

export interface AircraftStream {
  areas: Map<number, AreaData>;
  status: "loading" | "live" | "paused" | "unavailable";
}

/**
 * Drops areas older than MAX_AREA_AGE_MS. Run on a timer as well as on new data, so if
 * the feed goes quiet, old positions disappear instead of drifting on as if live; once
 * nothing is left, a "live" stream becomes "paused".
 */
export function pruneStale(state: AircraftStream, now: number): AircraftStream {
  let changed = false;
  const areas = new Map(state.areas);
  for (const [k, v] of areas) {
    if (now - v.fetchedAt > MAX_AREA_AGE_MS) {
      areas.delete(k);
      changed = true;
    }
  }
  if (!changed) return state;
  return { areas, status: areas.size === 0 && state.status === "live" ? "paused" : state.status };
}

/** When the newest area arrived, or null before any did. */
export function lastUpdate(areas: Map<number, AreaData>): number | null {
  let latest: number | null = null;
  for (const v of areas.values()) latest = Math.max(latest ?? 0, v.fetchedAt);
  return latest;
}

/**
 * Reads the aircraft stream every `intervalMs` while the tab is visible, adding each
 * area to the map as soon as it arrives. Waits longer after failures.
 */
export function useAircraftStream(intervalMs = 90_000): AircraftStream {
  const [state, setState] = useState<AircraftStream>({ areas: new Map(), status: "loading" });
  const failures = useRef(0);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    let controller: AbortController | undefined;
    let stopped = false;

    const schedule = (ms: number) => {
      clearTimeout(timer);
      timer = setTimeout(read, ms);
    };

    const read = async () => {
      if (document.visibilityState === "hidden") return; // resumes on visibilitychange
      controller = new AbortController();
      let error: string | undefined;
      try {
        const res = await fetch("/api/live/aircraft", { signal: controller.signal });
        if (!res.ok || !res.body) throw new Error(`Request failed (${res.status})`);
        const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
        let buffer = "";
        for (;;) {
          const { value, done } = await reader.read();
          if (done) break;
          buffer += value;
          const lines = buffer.split("\n");
          buffer = lines.pop() ?? "";
          for (const line of lines) {
            if (!line.trim()) continue;
            const msg = JSON.parse(line);
            if (msg.type === "area") {
              setState((s) => {
                const areas = new Map(s.areas);
                areas.set(msg.area, { fetchedAt: msg.fetchedAt, columns: msg.aircraft });
                return pruneStale({ areas, status: "live" }, Date.now());
              });
            } else if (msg.type === "done") {
              error = msg.error;
            }
          }
        }
      } catch (err) {
        if (controller.signal.aborted) return;
        error = err instanceof Error ? err.message : "unavailable";
      }
      if (error) {
        failures.current++;
        setState((s) => ({
          areas: s.areas,
          status: s.areas.size ? s.status : error === "paused" ? "paused" : "unavailable",
        }));
      } else {
        failures.current = 0;
      }
      if (!stopped) schedule(Math.min(intervalMs * 2 ** failures.current, 5 * 60_000));
    };

    const onVisible = () => {
      if (document.visibilityState === "visible") schedule(0);
      else clearTimeout(timer);
    };

    read();
    const pruner = setInterval(() => setState((s) => pruneStale(s, Date.now())), 30_000);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      stopped = true;
      clearTimeout(timer);
      clearInterval(pruner);
      controller?.abort();
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [intervalMs]);

  return state;
}
