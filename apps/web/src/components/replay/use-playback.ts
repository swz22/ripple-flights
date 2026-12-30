"use client";

import { useCallback, useEffect, useRef, useState } from "react";

/** Simulated minutes that pass per real second, at 1x speed. */
export const MINUTES_PER_SECOND = 30;

/**
 * Animation clock: advances `time` from start to end while playing. It opens at `begin`
 * (defaults to `start`) and, when `autoplay` is set, starts playing straight away.
 */
export function usePlayback(
  start: number,
  end: number,
  { begin = start, autoplay = false }: { begin?: number; autoplay?: boolean } = {},
) {
  const [time, setTime] = useState(begin);
  const [playing, setPlaying] = useState(autoplay);
  const [speed, setSpeed] = useState(1);
  const last = useRef<number | null>(null);

  useEffect(() => setTime(begin), [begin]);
  // The reduced-motion preference is only known after the first render, so follow
  // `autoplay` when it changes (it settles once, before the visitor touches anything).
  useEffect(() => setPlaying(autoplay), [autoplay]);

  useEffect(() => {
    if (!playing) {
      last.current = null;
      return;
    }
    let frame = 0;
    const tick = (now: number) => {
      const elapsed = last.current === null ? 0 : (now - last.current) / 1000;
      last.current = now;
      let finished = false;
      setTime((t) => {
        const next = t + elapsed * MINUTES_PER_SECOND * speed;
        if (next >= end) {
          finished = true;
          return end;
        }
        return next;
      });
      if (finished) setPlaying(false);
      else frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [playing, speed, end]);

  const toggle = useCallback(() => {
    setPlaying((p) => {
      // Pressing play at the end starts over.
      if (!p) setTime((t) => (t >= end ? start : t));
      return !p;
    });
  }, [start, end]);

  const seek = useCallback((t: number) => setTime(Math.max(start, Math.min(end, t))), [start, end]);

  return { time, playing, speed, setSpeed, toggle, seek };
}
