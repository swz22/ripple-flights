"use client";

import Link from "next/link";
import { useMemo } from "react";
import {
  curveAt,
  easeOut,
  type Frame,
  PLAY_SECONDS,
  useCanvasLoop,
} from "@/components/home/canvas";
import type { HeroData } from "@/lib/replay/hero-data";
import { formatClock } from "@/lib/replay/model";
import { MAP_HEIGHT, MAP_WIDTH } from "@/lib/replay/projection";

// Cool palette: ice blue to cyan to white.
const CYAN = "103,232,249";
const ICE = "125,211,252";
const WHITE = "240,249,255";
const BASE = "96,122,168";
const LAND = "#0d1527";

interface DesignProps {
  data: HeroData;
  outline: string;
  /** State borders, drawn very faintly where a design wants more depth. */
  borders?: string;
}

/** Seconds since an airport was reached (negative before). */
const ageOf = (frame: Frame, t: number) => (frame.day - t) * PLAY_SECONDS;
const sizeOf = (arrivals: number) => 4 + Math.sqrt(arrivals) * 3.2;

function useOutline(outline: string) {
  return useMemo(() => (typeof Path2D === "undefined" ? null : new Path2D(outline)), [outline]);
}

/** Points on a 7-unit grid that fall inside the US outline. */
function useDots(path: Path2D | null) {
  return useMemo(() => {
    if (!path || typeof document === "undefined") return [];
    const probe = document.createElement("canvas").getContext("2d");
    if (!probe) return [];
    const out: [number, number][] = [];
    for (let y = 3; y < MAP_HEIGHT; y += 7) {
      for (let x = 3; x < MAP_WIDTH; x += 7) if (probe.isPointInPath(path, x, y)) out.push([x, y]);
    }
    return out;
  }, [path]);
}

function drawLand(f: Frame, path: Path2D | null, fill = LAND, stroke = "rgba(96,122,168,0.35)") {
  if (!path) return;
  const { ctx, scale, toPx } = f;
  const [ox, oy] = toPx(0, 0);
  ctx.save();
  ctx.translate(ox, oy);
  ctx.scale(scale, scale);
  ctx.fillStyle = fill;
  ctx.fill(path);
  ctx.lineWidth = 0.8 / scale;
  ctx.strokeStyle = stroke;
  ctx.stroke(path);
  ctx.restore();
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

/** The stone-drop rings from the source airport at the start of the loop. */
function sourceRings(f: Frame, data: HeroData) {
  const [sx, sy] = data.source;
  for (let k = 0; k < 4; k++) {
    const age = f.time - k * 0.7;
    if (age < 0 || age > 3.2) continue;
    ring(f, sx, sy, 8 + easeOut(age / 3.2) * 260, 0.55 * (1 - age / 3.2), ICE, 1.5);
  }
  glowDot(f, sx, sy, 7, 0.9 + 0.1 * Math.sin(f.time * 3), ICE);
}

/** 1. Dot-matrix US, lit up by ripples spreading from each airport as delay arrives. */
export function DotMatrixRipples({ data, outline }: DesignProps) {
  const path = useOutline(outline);
  const dots = useDots(path);

  const ref = useCanvasLoop((f) => {
    const { ctx } = f;
    const [sx, sy] = data.source;
    const mainR = easeOut(f.time / 3.6) * 320;
    const mainFade = Math.max(0, 1 - f.time / 3.6);
    const active = data.airports
      .map((a) => ({ a, age: ageOf(f, a.t) }))
      .filter(({ age }) => age >= 0 && age < 2.2);

    for (const [x, y] of dots) {
      // Brightness from the opening wave and from each airport's own ripple.
      let lit = mainFade * Math.exp(-(((Math.hypot(x - sx, y - sy) - mainR) / 22) ** 2));
      for (const { a, age } of active) {
        const dx = x - a.x;
        const dy = y - a.y;
        if (Math.abs(dx) > 70 || Math.abs(dy) > 70) continue;
        const r = 4 + age * 30;
        lit += (1 - age / 2.2) * 0.9 * Math.exp(-(((Math.hypot(dx, dy) - r) / 7) ** 2));
      }
      lit = Math.min(1, lit);
      const [px, py] = f.toPx(x, y);
      const size = (1.1 + lit * 1.3) * Math.max(0.7, f.scale);
      ctx.fillStyle =
        lit > 0.05
          ? `rgba(${CYAN},${(0.25 + 0.75 * lit) * f.fade})`
          : `rgba(${BASE},${0.28 * f.fade})`;
      ctx.beginPath();
      ctx.arc(px, py, size, 0, Math.PI * 2);
      ctx.fill();
    }
    for (const a of data.airports) {
      const age = ageOf(f, a.t);
      if (age >= 0) glowDot(f, a.x, a.y, sizeOf(a.arrivals) * 0.35, Math.min(1, age * 2) * 0.8);
    }
    glowDot(f, sx, sy, 6, 0.95, ICE);
  });
  return <canvas ref={ref} className="h-full w-full" />;
}

/** 2. Ripple rings on the solid map: each airport sends out rings as delay arrives. */
export function MapRipples({ data, outline }: DesignProps) {
  const path = useOutline(outline);
  const ref = useCanvasLoop((f) => {
    drawLand(f, path);
    sourceRings(f, data);
    for (const a of data.airports) {
      const age = ageOf(f, a.t);
      if (age < 0) continue;
      const max = sizeOf(a.arrivals) * 4;
      for (const k of [0, 0.45]) {
        const t = (age - k) / 1.8;
        if (t > 0 && t < 1) ring(f, a.x, a.y, easeOut(t) * max, 0.7 * (1 - t), CYAN, 1.2);
      }
      glowDot(f, a.x, a.y, sizeOf(a.arrivals) * 0.3, Math.min(1, age * 2) * 0.75);
    }
  });
  return <canvas ref={ref} className="h-full w-full" />;
}

/** 3. Comets: delayed planes fly their real routes with short fading tails. */
export function Comets({ data, outline }: DesignProps) {
  const path = useOutline(outline);
  const ref = useCanvasLoop((f) => {
    const { ctx } = f;
    drawLand(f, path);
    for (const a of data.airports) {
      const [px, py] = f.toPx(a.x, a.y);
      ctx.fillStyle = `rgba(${BASE},${0.55 * f.fade})`;
      ctx.beginPath();
      ctx.arc(px, py, 1.4, 0, Math.PI * 2);
      ctx.fill();
    }
    sourceRings(f, data);
    ctx.lineCap = "round";
    for (const leg of data.legs) {
      const span = Math.max(leg.t1 - leg.t0, 0.004);
      const p = (f.day - leg.t0) / span;
      if (p < 0 || p > 1.6) continue;
      const strength = Math.min(1, 0.35 + leg.weight / 150);
      if (p <= 1) {
        // Tail: a short stretch of route behind the comet, fading out.
        const steps = 14;
        for (let i = 1; i <= steps; i++) {
          const a = curveAt(leg.from, leg.control, leg.to, Math.max(0, p - (i - 1) * 0.025));
          const b = curveAt(leg.from, leg.control, leg.to, Math.max(0, p - i * 0.025));
          const [ax, ay] = f.toPx(a[0], a[1]);
          const [bx, by] = f.toPx(b[0], b[1]);
          ctx.strokeStyle = `rgba(${ICE},${strength * 0.8 * (1 - i / steps) * f.fade})`;
          ctx.lineWidth = 2 * (1 - i / steps) + 0.4;
          ctx.beginPath();
          ctx.moveTo(ax, ay);
          ctx.lineTo(bx, by);
          ctx.stroke();
        }
        const [hx, hy] = curveAt(leg.from, leg.control, leg.to, p);
        glowDot(f, hx, hy, 1.6, strength, ICE);
      } else {
        // Landed: a soft pulse at the destination.
        const t = (p - 1) / 0.6;
        ring(f, leg.to[0], leg.to[1], 3 + easeOut(t) * 16, 0.6 * (1 - t) * strength, CYAN, 1.2);
      }
    }
  });
  return <canvas ref={ref} className="h-full w-full" />;
}

/** 4. Ink bloom: a soft glow spreads across the country as delay reaches each airport. */
export function InkBloom({ data, outline }: DesignProps) {
  const path = useOutline(outline);
  const ref = useCanvasLoop((f) => {
    const { ctx, scale, toPx } = f;
    drawLand(f, path, "#0b1222");
    if (!path) return;
    const [ox, oy] = toPx(0, 0);
    ctx.save();
    // Keep the ink inside the country, like ink in water held by the coastline.
    ctx.translate(ox, oy);
    ctx.scale(scale, scale);
    ctx.clip(path);
    ctx.setTransform(window.devicePixelRatio || 1, 0, 0, window.devicePixelRatio || 1, 0, 0);
    ctx.globalCompositeOperation = "lighter";
    const bloom = (x: number, y: number, r: number, alpha: number) => {
      const [px, py] = toPx(x, y);
      const g = ctx.createRadialGradient(px, py, 0, px, py, r * scale);
      g.addColorStop(0, `rgba(${CYAN},${alpha * f.fade})`);
      g.addColorStop(0.5, `rgba(56,189,248,${alpha * 0.45 * f.fade})`);
      g.addColorStop(1, "rgba(56,189,248,0)");
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(px, py, r * scale, 0, Math.PI * 2);
      ctx.fill();
    };
    const [sx, sy] = data.source;
    bloom(sx, sy, 30 + easeOut(f.time / 4) * 150, 0.5);
    for (const a of data.airports) {
      const age = ageOf(f, a.t);
      if (age < 0) continue;
      const grow = easeOut(age / 1.8);
      const breathe = 1 + 0.04 * Math.sin(f.time * 1.6 + a.x);
      bloom(a.x, a.y, (14 + Math.sqrt(a.arrivals) * 9) * grow * breathe, 0.22);
    }
    ctx.restore();
    ctx.globalCompositeOperation = "source-over";
    glowDot(f, sx, sy, 5, 0.9, ICE);
  });
  return <canvas ref={ref} className="h-full w-full" />;
}

/**
 * 5. Comets that make ripples: the dot-matrix US; delayed planes fly their real routes
 * as comets, and where each one lands, a ripple spreads through the dots. Cause, then
 * effect.
 */
export function CometRipples({ data, outline }: DesignProps) {
  const path = useOutline(outline);
  const dots = useDots(path);
  // The biggest delayed flights only, so it stays calm rather than busy.
  const legs = useMemo(
    () => [...data.legs].sort((a, b) => b.weight - a.weight).slice(0, 120),
    [data.legs],
  );

  const ref = useCanvasLoop((f) => {
    const { ctx } = f;
    const [sx, sy] = data.source;
    const mainR = easeOut(f.time / 3.6) * 320;
    const mainFade = Math.max(0, 1 - f.time / 3.6);

    // Ripples start where (and when) each delayed plane lands.
    const ripples: { x: number; y: number; age: number; strength: number }[] = [];
    for (const leg of legs) {
      // Planes flying back to the source don't spread delay anywhere new.
      if (leg.to[0] === sx && leg.to[1] === sy) continue;
      const age = (f.day - leg.t1) * PLAY_SECONDS;
      if (age >= 0 && age < 2.4) {
        ripples.push({
          x: leg.to[0],
          y: leg.to[1],
          age,
          strength: Math.min(1, 0.45 + leg.weight / 140),
        });
      }
    }

    for (const [x, y] of dots) {
      let lit = mainFade * 0.85 * Math.exp(-(((Math.hypot(x - sx, y - sy) - mainR) / 22) ** 2));
      for (const r of ripples) {
        const dx = x - r.x;
        const dy = y - r.y;
        if (Math.abs(dx) > 80 || Math.abs(dy) > 80) continue;
        const radius = 4 + r.age * 30;
        lit +=
          r.strength * (1 - r.age / 2.4) * Math.exp(-(((Math.hypot(dx, dy) - radius) / 7) ** 2));
      }
      lit = Math.min(1, lit);
      const [px, py] = f.toPx(x, y);
      ctx.fillStyle =
        lit > 0.05
          ? `rgba(${CYAN},${(0.22 + 0.78 * lit) * f.fade})`
          : `rgba(${BASE},${0.26 * f.fade})`;
      ctx.beginPath();
      ctx.arc(px, py, (1.1 + lit * 1.3) * Math.max(0.7, f.scale), 0, Math.PI * 2);
      ctx.fill();
    }

    // One soft ring for the bigger landings, so the spread reads even at a glance.
    for (const r of ripples) {
      if (r.strength > 0.8)
        ring(f, r.x, r.y, 6 + easeOut(r.age / 2.4) * 60, 0.35 * (1 - r.age / 2.4), CYAN, 1);
    }

    ctx.lineCap = "round";
    for (const leg of legs) {
      const p = (f.day - leg.t0) / Math.max(leg.t1 - leg.t0, 0.004);
      if (p < 0) continue;
      if (p > 1) {
        // Landed: the airport stays softly lit.
        glowDot(f, leg.to[0], leg.to[1], 1.4, 0.55);
        continue;
      }
      const steps = 14;
      for (let i = 1; i <= steps; i++) {
        const a = curveAt(leg.from, leg.control, leg.to, Math.max(0, p - (i - 1) * 0.025));
        const b = curveAt(leg.from, leg.control, leg.to, Math.max(0, p - i * 0.025));
        const [ax, ay] = f.toPx(a[0], a[1]);
        const [bx, by] = f.toPx(b[0], b[1]);
        ctx.strokeStyle = `rgba(${WHITE},${0.7 * (1 - i / steps) * f.fade})`;
        ctx.lineWidth = 2 * (1 - i / steps) + 0.4;
        ctx.beginPath();
        ctx.moveTo(ax, ay);
        ctx.lineTo(bx, by);
        ctx.stroke();
      }
      const [hx, hy] = curveAt(leg.from, leg.control, leg.to, p);
      glowDot(f, hx, hy, 1.6, 0.95, ICE);
    }
    glowDot(f, sx, sy, 6, 0.95, ICE);
  });
  return <canvas ref={ref} className="h-full w-full" />;
}

/** A ring with a soft halo under a crisp line, so it reads clearly on the dark map. */
function glowRing(f: Frame, x: number, y: number, r: number, alpha: number, width = 2) {
  if (alpha <= 0.01 || r <= 0) return;
  ring(f, x, y, r, alpha * 0.35, CYAN, width * 3.5);
  ring(f, x, y, r, alpha, "165,243,252", width);
}

/**
 * 6. Comets and ripples on the map: luminous comets fly the biggest delayed routes; where
 * each lands, water-like rings and a brief splash of light spread out. Airports the delay
 * reached stay softly lit, so the country fills in over the loop.
 */
export function CometRipplesMap({ data, outline, borders }: DesignProps) {
  const land = useOutline(outline);
  const states = useMemo(
    () => (borders && typeof Path2D !== "undefined" ? new Path2D(borders) : null),
    [borders],
  );
  const legs = useMemo(
    () => [...data.legs].sort((a, b) => b.weight - a.weight).slice(0, 120),
    [data.legs],
  );

  const ref = useCanvasLoop((f) => {
    const { ctx, scale, toPx, fade } = f;
    const [sx, sy] = data.source;
    const [ox, oy] = toPx(0, 0);

    // Land: a gentle top-to-bottom shade, a fine coastline and barely-there state lines.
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
      // Coastline: a faint wide glow under a brighter line, so the country's shape pops.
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

    // Opening: slow, wide rings from the source, like a stone dropped in still water.
    for (let k = 0; k < 3; k++) {
      const age = f.time - k * 0.9;
      if (age > 0 && age < 4) {
        const t = age / 4;
        glowRing(f, sx, sy, 10 + easeOut(t) * 300, 0.6 * (1 - t), 1.6);
      }
    }

    // Landings: rings and a brief splash where each delayed plane arrives.
    for (const leg of legs) {
      const homeward = leg.to[0] === sx && leg.to[1] === sy;
      const age = (f.day - leg.t1) * PLAY_SECONDS;
      if (homeward || age < 0) continue;
      const strength = Math.min(1, 0.4 + leg.weight / 150);
      const [lx, ly] = leg.to;
      // Kept small and quick to fade, so even the busiest moment stays calm.
      if (age < 1.6) {
        const t = age / 1.6;
        const max = 12 + strength * 28;
        glowRing(f, lx, ly, easeOut(t) * max, 0.9 * strength * (1 - t) ** 1.4, 2);
        if (strength > 0.75 && age > 0.3) {
          const t2 = (age - 0.3) / 1.3;
          glowRing(f, lx, ly, easeOut(t2) * max * 0.6, 0.65 * strength * (1 - t2) ** 1.4, 1.5);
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
      // Afterwards the airport stays softly lit, building a constellation.
      glowDot(f, lx, ly, 1.3 + strength * 0.8, Math.min(1, age * 1.5) * 0.5);
    }

    // Comets with tapering, glowing tails.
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
  });
  return <canvas ref={ref} className="h-full w-full" />;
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
 * 7. Option 6 plus: a clock and running count, an ending beat with the day's totals,
 * merged ripples at busy airports, lighter detail on phones, brief labels on the
 * biggest airports, and a click-through to the full replay.
 */
export function CometRipplesStory({
  data,
  outline,
  borders,
  extras,
}: DesignProps & { extras: StoryExtras }) {
  const land = useOutline(outline);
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

      // Brief labels on the biggest airports as the delay first reaches them.
      ctx.textAlign = "center";
      ctx.font = `600 ${small ? 10 : 12}px system-ui, sans-serif`;
      for (const a of labelled) {
        const age = ageOf(f, a.t);
        if (age < 0 || age > 2.2) continue;
        const alpha = Math.min(1, age / 0.3) * Math.min(1, (2.2 - age) / 0.5) * fade;
        const [px, py] = toPx(a.x, a.y);
        ctx.fillStyle = `rgba(${WHITE},${0.9 * alpha})`;
        ctx.fillText(a.code, px, py - 14);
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
        const reached = data.passedOnAt.filter((t) => t <= f.day).length;
        line([
          {
            text: `${formatClock(minutes)} ${extras.tzLabel}`,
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
  );

  return (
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
  );
}
