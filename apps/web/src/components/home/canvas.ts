"use client";

import { useEffect, useRef } from "react";
import { MAP_HEIGHT, MAP_WIDTH } from "@/lib/replay/projection";

/** Seconds the day takes to play, then how long the finished picture holds. */
export const PLAY_SECONDS = 9;
export const LOOP_SECONDS = 12;
/** The still frame (for reduced motion, and before the animation starts): the finished day. */
const STILL_SECONDS = PLAY_SECONDS + 1;

export interface Frame {
  ctx: CanvasRenderingContext2D;
  /** Seconds into the loop. */
  time: number;
  /** Progress through the day, 0-1. */
  day: number;
  /** Fade for the end of the loop, 1 = fully visible. */
  fade: number;
  /** Map units to pixels. */
  scale: number;
  /** Convert a map position to canvas pixels. */
  toPx: (x: number, y: number) => [number, number];
  width: number;
  height: number;
  /** Height of the empty strip reserved below the map (0 if none). */
  strip: number;
}

/**
 * Runs `draw` on every animation frame while the canvas is on screen. Handles sharp
 * rendering on high-resolution screens and resizing, and shows one still frame (the
 * finished day) for visitors who ask their device to reduce motion.
 */
export function useCanvasLoop(
  draw: (frame: Frame) => void,
  /** Pixels to keep free below the map for text, given the canvas width. */
  stripFor: (width: number) => number = () => 0,
  /** Paused: hold the still frame (the finished day) until played again. */
  paused = false,
) {
  const pausedRef = useRef(paused);
  const controls = useRef<((paused: boolean) => void) | null>(null);
  const stripRef = useRef(stripFor);
  stripRef.current = stripFor;
  const ref = useRef<HTMLCanvasElement>(null);
  const drawRef = useRef(draw);
  drawRef.current = draw;

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let width = 0;
    let height = 0;
    let raf = 0;
    let visible = false;
    let start = performance.now();

    const render = (time: number) => {
      // Nothing to draw until the canvas has a size (the pause control can ask earlier).
      if (!width || !height) return;
      const dpr = window.devicePixelRatio || 1;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, width, height);
      const strip = stripRef.current(width);
      const mapHeight = height - strip;
      const scale = Math.min(width / MAP_WIDTH, mapHeight / MAP_HEIGHT) * 0.96;
      const ox = (width - MAP_WIDTH * scale) / 2;
      const oy = (mapHeight - MAP_HEIGHT * scale) / 2;
      const fadeStart = LOOP_SECONDS - 1;
      drawRef.current({
        ctx,
        time,
        day: Math.min(1, time / PLAY_SECONDS),
        fade: time > fadeStart ? Math.max(0, LOOP_SECONDS - time) : 1,
        scale,
        toPx: (x, y) => [ox + x * scale, oy + y * scale],
        width,
        height,
        strip,
      });
    };

    const tick = (now: number) => {
      render(((now - start) / 1000) % LOOP_SECONDS);
      raf = requestAnimationFrame(tick);
    };
    const play = () => {
      if (reduced || pausedRef.current) return render(STILL_SECONDS);
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(tick);
    };

    const resize = new ResizeObserver(([entry]) => {
      width = entry.contentRect.width;
      height = entry.contentRect.height;
      const dpr = window.devicePixelRatio || 1;
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      if (reduced || !visible) render(STILL_SECONDS);
    });
    resize.observe(canvas);

    // Only animate while on screen; restart from the beginning each time it comes back.
    const seen = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      if (visible) {
        start = performance.now();
        play();
      } else cancelAnimationFrame(raf);
    });
    seen.observe(canvas);

    controls.current = (nowPaused) => {
      cancelAnimationFrame(raf);
      if (nowPaused || !visible) return render(STILL_SECONDS);
      start = performance.now();
      play();
    };

    return () => {
      controls.current = null;
      cancelAnimationFrame(raf);
      resize.disconnect();
      seen.disconnect();
    };
  }, []);

  useEffect(() => {
    pausedRef.current = paused;
    controls.current?.(paused);
  }, [paused]);

  return ref;
}

/** Point on a quadratic curve. */
export function curveAt(
  a: [number, number],
  c: [number, number],
  b: [number, number],
  t: number,
): [number, number] {
  const u = 1 - t;
  return [
    u * u * a[0] + 2 * u * t * c[0] + t * t * b[0],
    u * u * a[1] + 2 * u * t * c[1] + t * t * b[1],
  ];
}

export const easeOut = (t: number) => 1 - (1 - Math.min(1, Math.max(0, t))) ** 3;
