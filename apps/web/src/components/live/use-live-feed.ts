"use client";

import { useEffect, useRef, useState } from "react";

export interface FeedState<T> {
  data: T | null;
  /** Set when the latest attempt failed; earlier data is kept. */
  error: string | null;
  loading: boolean;
}

/**
 * Polls a live endpoint while the tab is visible. Pauses when the tab is hidden, and
 * waits longer after each failure (up to 5 minutes) so a broken feed isn't hammered.
 */
export function useLiveFeed<T>(url: string, intervalMs: number): FeedState<T> {
  const [state, setState] = useState<FeedState<T>>({ data: null, error: null, loading: true });
  const failures = useRef(0);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    let controller: AbortController | undefined;
    let stopped = false;

    const schedule = (ms: number) => {
      clearTimeout(timer);
      timer = setTimeout(poll, ms);
    };
    const poll = async () => {
      if (document.visibilityState === "hidden") return; // resumes on visibilitychange
      controller = new AbortController();
      try {
        const res = await fetch(url, { signal: controller.signal });
        const body = await res.json();
        if (!res.ok) throw new Error(body?.error ?? `Request failed (${res.status})`);
        failures.current = 0;
        setState({ data: body as T, error: null, loading: false });
      } catch (err) {
        if (controller.signal.aborted) return;
        failures.current++;
        setState((s) => ({
          ...s,
          loading: false,
          error: err instanceof Error ? err.message : "Unavailable",
        }));
      }
      if (!stopped) {
        schedule(Math.min(intervalMs * 2 ** failures.current, 5 * 60_000));
      }
    };
    const onVisible = () => {
      if (document.visibilityState === "visible") schedule(0);
      else clearTimeout(timer);
    };

    poll();
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      stopped = true;
      clearTimeout(timer);
      controller?.abort();
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [url, intervalMs]);

  return state;
}
