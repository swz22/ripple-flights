"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import type { HeroData } from "@/lib/replay/hero-data";
import { formatClock } from "@/lib/replay/model";
import { MAP_HEIGHT } from "@/lib/replay/projection";
import { curveAt, easeOut, type Frame, PLAY_SECONDS, useCanvasLoop } from "./canvas";

// Cool palette: ice blue to cyan to white.
const CYAN = "103,232,249";
const ICE = "125,211,252";
const WHITE = "240,249,255";

/** Seconds since an airport was reached (negative before). */
const ageOf = (frame: Frame, t: number) => (frame.day - t) * PLAY_SECONDS;

function useOutline(outline: string) {
  return useMemo(() => (typeof Path2D === "undefined" ? null : new Path2D(outline)), [outline]);
}

function ring(f: Frame, x: number, y: number, r: number, alpha: number, color = CYAN, width = 1.5) {
  if (alpha <= 0.01 || r <= 0) return;
  const [px, py] = f.toPx(x, y);
  f.ctx.beginPath();
  f.ctx.arc(px, py, r * f.scale, 0, Math.PI * 2);
  f.ctx.strokeStyle = `rgba(${color},${alpha * f.fade})`;
  f.ctx.lineWidth = width;
  f.ctx.stroke();
}

function glowDot(f: Frame, x: number, y: number, r: number, alpha: number, color = CYAN) {
  const [px, py] = f.toPx(x, y);
  const radius = r * f.scale;
  const g = f.ctx.createRadialGradient(px, py, 0, px, py, radius * 3);
  g.addColorStop(0, `rgba(${WHITE},${alpha * f.fade})`);
  g.addColorStop(0.25, `rgba(${color},${0.6 * alpha * f.fade})`);
  g.addColorStop(1, `rgba(${color},0)`);
  f.ctx.fillStyle = g;
  f.ctx.beginPath();
  f.ctx.arc(px, py, radius * 3, 0, Math.PI * 2);
  f.ctx.fill();
}

/** A ring with a soft halo under a crisp line, so it reads clearly on the dark map. */
function glowRing(f: Frame, x: number, y: number, r: number, alpha: number, width = 2) {
  if (alpha <= 0.01 || r <= 0) return;
  ring(f, x, y, r, alpha * 0.35, CYAN, width * 3.5);
  ring(f, x, y, r, alpha, "165,243,252", width);
}

interface HeroAnimationProps {
  data: HeroData;
  /** US outline and state borders as SVG path data, in map units. */
  outline: string;
  borders: string;
  extras: StoryExtras;
}

export interface StoryExtras {
  /** Time zone label for the clock, e.g. "CDT". */
  tzLabel: string;
  /** Headline numbers for the ending, from the day's summary. */
  totals: { airports: number; minutes: number };
  /** Where clicking the map goes. */
  href: string;
  /** The airport the delay started at, e.g. "DFW". */
  sourceCode: string;
  label: string;
}

/** Ripples at the same airport closer together than this (seconds) are merged. */
const MERGE_SECONDS = 0.8;

/**
 * The home page hero: the featured day's delay spreading from one airport.
 *
 * - The day plays in 9 seconds, holds on the totals, then loops.
 * - Comets are the biggest delayed flights in the source airport's chains, flying their
 *   real routes; where each lands, rings spread out (merged at busy airports, and none
 *   for planes flying back to the source).
 * - A strip below the map shows the clock and how many airports have passed the delay on,
 *   then the day's totals.
 * - Phones get fewer comets and bolder rings. Clicking opens the full replay.
 */
export function HeroAnimation({ data, outline, borders, extras }: HeroAnimationProps) {
  const land = useOutline(outline);
  // Anything that moves on its own for more than 5 seconds needs a way to stop it.
  const [paused, setPaused] = useState(false);
  const states = useMemo(
    () => (borders && typeof Path2D !== "undefined" ? new Path2D(borders) : null),
    [borders],
  );
  const [sx, sy] = data.source;
  const byWeight = useMemo(() => [...data.legs].sort((a, b) => b.weight - a.weight), [data.legs]);

  // Which landings start a ripple: skip planes flying home, and merge landings at the same
  // airport that come close together, so busy airports don't stack rings.
  const rippleFlags = useMemo(() => {
    const last = new Map<string, number>();
    const flags = new Map<(typeof data.legs)[number], boolean>();
    for (const leg of [...byWeight.slice(0, 120)].sort((a, b) => a.t1 - b.t1)) {
      const key = `${leg.to[0]},${leg.to[1]}`;
      const homeward = leg.to[0] === sx && leg.to[1] === sy;
      const prev = last.get(key);
      const merged = prev !== undefined && (leg.t1 - prev) * PLAY_SECONDS < MERGE_SECONDS;
      flags.set(leg, !homeward && !merged);
      if (!homeward && !merged) last.set(key, leg.t1);
    }
    return flags;
  }, [byWeight, sx, sy]);

  // The six airports that received the most delayed planes get a brief label.
  const labelled = useMemo(
    () => [...data.airports].sort((a, b) => b.arrivals - a.arrivals).slice(0, 6),
    [data.airports],
  );

  const ref = useCanvasLoop(
    (f) => {
      const { ctx, scale, toPx, fade, width } = f;
      const small = width < 640;
      // Phones: fewer comets and bolder rings, so it stays crisp at small sizes.
      const legs = byWeight.slice(0, small ? 60 : 120);
      const ringWidth = small ? 2.4 : 2;
      const [ox, oy] = toPx(0, 0);

      if (land) {
        ctx.save();
        ctx.translate(ox, oy);
        ctx.scale(scale, scale);
        const shade = ctx.createLinearGradient(0, 0, 0, MAP_HEIGHT);
        shade.addColorStop(0, "#111b33");
        shade.addColorStop(1, "#0a1221");
        ctx.fillStyle = shade;
        ctx.fill(land);
        if (states) {
          ctx.lineWidth = 0.5 / scale;
          ctx.strokeStyle = "rgba(130,165,220,0.16)";
          ctx.stroke(states);
        }
        ctx.lineJoin = "round";
        ctx.lineWidth = 4 / scale;
        ctx.strokeStyle = "rgba(125,190,255,0.10)";
        ctx.stroke(land);
        ctx.lineWidth = 1.4 / scale;
        ctx.strokeStyle = "rgba(150,200,255,0.62)";
        ctx.stroke(land);
        ctx.restore();
      }

      ctx.globalCompositeOperation = "lighter";
      for (let k = 0; k < 3; k++) {
        const age = f.time - k * 0.9;
        if (age > 0 && age < 4) {
          const t = age / 4;
          glowRing(f, sx, sy, 10 + easeOut(t) * 300, 0.6 * (1 - t), 1.6);
        }
      }

      for (const leg of legs) {
        const homeward = leg.to[0] === sx && leg.to[1] === sy;
        const age = (f.day - leg.t1) * PLAY_SECONDS;
        if (homeward || age < 0) continue;
        const strength = Math.min(1, 0.4 + leg.weight / 150);
        const [lx, ly] = leg.to;
        if (rippleFlags.get(leg) && age < 1.6) {
          const t = age / 1.6;
          const max = 12 + strength * 28;
          glowRing(f, lx, ly, easeOut(t) * max, 0.9 * strength * (1 - t) ** 1.4, ringWidth);
          if (strength > 0.75 && age > 0.3) {
            const t2 = (age - 0.3) / 1.3;
            glowRing(
              f,
              lx,
              ly,
              easeOut(t2) * max * 0.6,
              0.65 * strength * (1 - t2) ** 1.4,
              ringWidth * 0.75,
            );
          }
          if (age < 0.9) {
            const [px, py] = toPx(lx, ly);
            const r = (6 + easeOut(age / 0.9) * 22 * strength) * scale;
            const splash = ctx.createRadialGradient(px, py, 0, px, py, r);
            splash.addColorStop(0, `rgba(${CYAN},${0.35 * (1 - age / 0.9) * fade})`);
            splash.addColorStop(1, `rgba(${CYAN},0)`);
            ctx.fillStyle = splash;
            ctx.beginPath();
            ctx.arc(px, py, r, 0, Math.PI * 2);
            ctx.fill();
          }
        }
        glowDot(f, lx, ly, 1.3 + strength * 0.8, Math.min(1, age * 1.5) * 0.5);
      }

      ctx.lineCap = "round";
      for (const leg of legs) {
        const p = (f.day - leg.t0) / Math.max(leg.t1 - leg.t0, 0.004);
        if (p < 0 || p > 1) continue;
        const strength = Math.min(1, 0.5 + leg.weight / 160);
        const steps = 18;
        for (let i = 1; i <= steps; i++) {
          const a = curveAt(leg.from, leg.control, leg.to, Math.max(0, p - (i - 1) * 0.022));
          const b = curveAt(leg.from, leg.control, leg.to, Math.max(0, p - i * 0.022));
          const [ax, ay] = toPx(a[0], a[1]);
          const [bx, by] = toPx(b[0], b[1]);
          const k = 1 - i / steps;
          ctx.strokeStyle = `rgba(${i < 4 ? WHITE : ICE},${0.75 * strength * k * k * fade})`;
          ctx.lineWidth = 0.5 + 2.2 * k;
          ctx.beginPath();
          ctx.moveTo(ax, ay);
          ctx.lineTo(bx, by);
          ctx.stroke();
        }
        const [hx, hy] = curveAt(leg.from, leg.control, leg.to, p);
        glowDot(f, hx, hy, 1.8, strength, ICE);
      }
      ctx.globalCompositeOperation = "source-over";
      glowDot(f, sx, sy, 6, 0.9 + 0.1 * Math.sin(f.time * 2.5), ICE);

      // The airport the story starts from keeps its label the whole time.
      ctx.textAlign = "center";
      ctx.font = `700 ${small ? 11 : 13}px system-ui, sans-serif`;
      const [spx, spy] = toPx(sx, sy);
      ctx.fillStyle = `rgba(${WHITE},${0.95 * fade})`;
      ctx.fillText(extras.sourceCode, spx, spy + (small ? 20 : 26));

      // Brief labels on the biggest airports as the delay first reaches them.
      ctx.textAlign = "center";
      ctx.font = `600 ${small ? 10 : 12}px system-ui, sans-serif`;
      for (const a of labelled) {
        const age = ageOf(f, a.t);
        if (age < 0 || age > 2.2) continue;
        const alpha = Math.min(1, age / 0.3) * Math.min(1, (2.2 - age) / 0.5) * fade;
        const [px, py] = toPx(a.x, a.y);
        // Kept inside the canvas, so coastal airports like SFO aren't cut off.
        const half = ctx.measureText(a.code).width / 2 + 4;
        ctx.fillStyle = `rgba(${WHITE},${0.9 * alpha})`;
        ctx.fillText(a.code, Math.min(f.width - half, Math.max(half, px)), py - 14);
      }

      // Clock and running count while the day plays, then the day's totals: one line in the
      // strip below the map, right-aligned, so it never covers part of the country.
      const right = f.width - (small ? 10 : 16);
      const baseline = f.height - f.strip / 2 + (small ? 4 : 5);
      ctx.textAlign = "right";
      const line = (parts: { text: string; font: string; color: string }[]) => {
        let x = right;
        for (const part of [...parts].reverse()) {
          ctx.font = part.font;
          ctx.fillStyle = part.color;
          ctx.fillText(part.text, x, baseline);
          x -= ctx.measureText(part.text).width;
        }
      };
      const body = `${small ? 11 : 13}px system-ui, sans-serif`;
      const strong = `600 ${small ? 11 : 13}px system-ui, sans-serif`;
      if (f.time < PLAY_SECONDS + 0.3) {
        const minutes = data.startMin + f.day * (data.endMin - data.startMin);
        // The day's total also counts airports off this map (Alaska, Hawaii, Puerto Rico);
        // add them by the end of the day so the count lands on the same total.
        const offMap = Math.max(0, extras.totals.airports - data.passedOnAt.length);
        const reached =
          data.passedOnAt.filter((t) => t <= f.day).length + (f.day >= 1 ? offMap : 0);
        const clock = formatClock(minutes);
        const nextDay = clock.endsWith(" +1");
        line([
          {
            text: `${nextDay ? clock.slice(0, -3) : clock} ${extras.tzLabel}${nextDay ? " (next day)" : ""}`,
            font: `600 ${small ? 11 : 13}px ui-monospace, SFMono-Regular, Menlo, monospace`,
            color: `rgba(${WHITE},0.92)`,
          },
          {
            text:
              reached === 0
                ? `  ·  Delay starting at ${extras.sourceCode}`
                : `  ·  ${reached} airports reached`,
            font: body,
            color: `rgba(${ICE},0.85)`,
          },
        ]);
      } else {
        const alpha = Math.min(1, (f.time - PLAY_SECONDS) / 0.6) * fade;
        line([
          {
            text: `${extras.totals.airports} airports · ${extras.totals.minutes.toLocaleString("en-US")} minutes of delay`,
            font: strong,
            color: `rgba(${WHITE},${alpha})`,
          },
          ...(small
            ? []
            : [
                {
                  text: " passed on from one airport in one day",
                  font: body,
                  color: `rgba(${ICE},${0.85 * alpha})`,
                },
              ]),
        ]);
      }
    },
    (width) => (width < 640 ? 26 : 36),
    paused,
  );

  return (
    <div className="relative h-full w-full">
      <Link
        href={extras.href}
        aria-label={extras.label}
        className="group relative block h-full w-full focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-300"
      >
        <canvas ref={ref} className="h-full w-full" />
        <span className="pointer-events-none absolute top-3 right-3 rounded-full border border-white/15 bg-slate-950/70 px-3 py-1 text-xs text-slate-200 opacity-0 backdrop-blur transition group-hover:opacity-100 group-focus-visible:opacity-100">
          Watch the full replay →
        </span>
      </Link>
      {/* Bottom left, in the strip under the map (the caption is on the right). */}
      <button
        type="button"
        onClick={() => setPaused((p) => !p)}
        aria-pressed={paused}
        className="absolute bottom-0 left-1 flex items-center gap-1.5 rounded-full px-2 py-1.5 text-xs text-slate-300 transition hover:text-white motion-reduce:hidden"
      >
        <svg viewBox="0 0 16 16" className="size-3" fill="currentColor" aria-hidden="true">
          {paused ? <path d="M4 2.5v11l9-5.5z" /> : <path d="M4 2h3v12H4zM9 2h3v12H9z" />}
        </svg>
        {paused ? "Play" : "Pause"}
        <span className="sr-only"> the animation</span>
      </button>
    </div>
  );
}
