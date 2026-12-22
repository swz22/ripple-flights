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
                for (const [k, v] of areas) {
                  if (Date.now() - v.fetchedAt > MAX_AREA_AGE_MS) areas.delete(k);
                }
                return { areas, status: "live" };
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
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      stopped = true;
      clearTimeout(timer);
      controller?.abort();
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [intervalMs]);

  return state;
}
