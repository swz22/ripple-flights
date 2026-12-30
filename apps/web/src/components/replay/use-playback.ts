"use client";

import { useCallback, useEffect, useRef, useState } from "react";

/** Simulated minutes that pass per real second, at 1x speed. */
export const MINUTES_PER_SECOND = 30;

/** How much faster the quiet hours play before the story starts. */
export const CRUISE_FACTOR = 6;
/** Minutes before the story starts over which playback eases back to normal speed. */
const EASE_MINUTES = 60;

/**
 * Speed multiplier while fast-forwarding to `until`: CRUISE_FACTOR through the quiet
 * hours, easing to 1 over the last hour, and 1 from `until` on.
 */
export function cruiseBoost(time: number, until: number): number {
  if (time >= until) return 1;
  const share = Math.min(1, (until - time) / EASE_MINUTES);
  return 1 + (CRUISE_FACTOR - 1) * share;
}

/**
 * Animation clock: advances `time` from start to end while playing. It opens at `begin`
 * (defaults to `start`) and, when `autoplay` is set, starts playing straight away. With
 * `cruiseUntil`, the first run fast-forwards to that time (see cruiseBoost); touching any
 * control ends it, so revisiting the morning later plays at normal speed.
 */
export function usePlayback(
  start: number,
  end: number,
  {
    begin = start,
    autoplay = false,
    cruiseUntil,
  }: { begin?: number; autoplay?: boolean; cruiseUntil?: number } = {},
) {
  const [time, setTime] = useState(begin);
  const [playing, setPlaying] = useState(autoplay);
  const [speed, setSpeedState] = useState(1);
  const [cruising, setCruising] = useState(cruiseUntil !== undefined);
  const last = useRef<number | null>(null);

  useEffect(() => setTime(begin), [begin]);
  useEffect(() => setCruising(cruiseUntil !== undefined), [cruiseUntil]);
  // The fast-forward ends once the clock reaches the start of the story.
  useEffect(() => {
    if (cruising && cruiseUntil !== undefined && time >= cruiseUntil) setCruising(false);
  }, [cruising, cruiseUntil, time]);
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
        const boost = cruising && cruiseUntil !== undefined ? cruiseBoost(t, cruiseUntil) : 1;
        const next = t + elapsed * MINUTES_PER_SECOND * speed * boost;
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
  }, [playing, speed, end, cruising, cruiseUntil]);

  const toggle = useCallback(() => {
    setCruising(false);
    setPlaying((p) => {
      // Pressing play at the end starts over.
      if (!p) setTime((t) => (t >= end ? start : t));
      return !p;
    });
  }, [start, end]);

  const seek = useCallback(
    (t: number) => {
      setCruising(false);
      setTime(Math.max(start, Math.min(end, t)));
    },
    [start, end],
  );
  const setSpeed = useCallback((s: number) => {
    setCruising(false);
    setSpeedState(s);
  }, []);

  return { time, playing, speed, setSpeed, toggle, seek, cruising: cruising && playing };
}
