"use client";

import { LinearInterpolator, OrthographicView } from "@deck.gl/core";
import { IconLayer, ScatterplotLayer, TextLayer } from "@deck.gl/layers";
import DeckGL from "@deck.gl/react";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  baseLayers,
  CARTESIAN,
  useFitZoom,
  useMapGeneration,
  usePrefersReducedMotion,
} from "@/components/map/us-base";
import { AIRPORT_PLACES } from "@/lib/analytics/data";
import { declutter } from "@/lib/live/declutter";
import { type AirportEvent, EVENT_LABELS } from "@/lib/live/faa";
import type { LivePlane } from "@/lib/live/merge";
import { deadReckon, screenAngle } from "@/lib/live/motion";
import { MAP_HEIGHT, MAP_WIDTH, project } from "@/lib/replay/projection";
import { STATUS_RGB } from "./status";

/** Redraws per second. Planes move about a pixel every 15 s at country scale. */
const FPS = 4;
/** How far past "whole US" you can zoom, in doublings: about a metro region at most. */
const MAX_ZOOM_IN = 4;
/** Zoom levels (doublings past "whole US") where planes become silhouettes, then get labels. */
const SILHOUETTE_FROM = 1.5;
const LABELS_FROM = 2.5;
/** Airport dots appear from this zoom, with their codes from the next. */
const AIRPORTS_FROM = 1;
const AIRPORT_CODES_FROM = 2;
const MAX_LABELS = 250;

// Gentler scroll-wheel zoom than the default, so a flick doesn't jump straight in.
const VIEW = new OrthographicView({
  id: "live",
  controller: { scrollZoom: { speed: 0.004, smooth: true } },
});

/** Every airport in the flight data, for landmarks when zoomed in. */
const LANDMARKS = Object.entries(AIRPORT_PLACES).flatMap(([code, [, lat, lon]]) => {
  const position = project(lon, lat);
  return position ? [{ code, position }] : [];
});

const icon = (svg: string) => ({
  url: `data:image/svg+xml;base64,${btoa(svg)}`,
  width: 64,
  height: 64,
  mask: true,
});
const ARROW = icon(
  '<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64" viewBox="0 0 64 64"><path d="M32 4 L44 52 L32 42 L20 52 Z" fill="#fff"/></svg>',
);
const AIRLINER = icon(
  '<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64" viewBox="0 0 64 64"><path d="M32 2c2.2 0 3.5 3.2 3.5 7v14l22 12v5l-22-6v12l7 5v4L32 52l-10.5 3v-4l7-5V34l-22 6v-5l22-12V9c0-3.8 1.3-7 3.5-7z" fill="#fff"/></svg>',
);

// Status markers, matching the key's ■ ▲ ● (STATUS_ICON).
const SQUARE = icon(
  '<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64" viewBox="0 0 64 64"><rect x="10" y="10" width="44" height="44" rx="4" fill="#fff"/></svg>',
);
const TRIANGLE = icon(
  '<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64" viewBox="0 0 64 64"><path d="M32 6 L60 56 L4 56 Z" fill="#fff"/></svg>',
);
const CIRCLE = icon(
  '<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64" viewBox="0 0 64 64"><circle cx="32" cy="32" r="26" fill="#fff"/></svg>',
);
const STATUS_SHAPE: Record<AirportEvent["kind"], ReturnType<typeof icon>> = {
  ground_stop: SQUARE,
  ground_delay: TRIANGLE,
  departure_delay: CIRCLE,
  arrival_delay: CIRCLE,
};

interface Plane {
  plane: LivePlane;
  position: [number, number];
  angle: number;
}

interface AirportMark {
  code: string;
  name: string | null;
  position: [number, number];
  kind: AirportEvent["kind"];
}

export interface FocusRequest {
  lat: number;
  lon: number;
  /** The airport to highlight briefly once there. */
  code?: string;
  /** Changes on every request, so asking for the same airport twice still moves the map. */
  nonce: number;
}

interface ViewState {
  target: [number, number, number];
  zoom: number;
  transitionDuration?: number;
  transitionInterpolator?: LinearInterpolator;
}

interface LiveMapProps {
  planes: LivePlane[];
  events: AirportEvent[];
  focus: FocusRequest | null;
  onAirportClick: (code: string) => void;
}

/** Current time, ticking a few times a second. */
function useNow(fps: number) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000 / fps);
    return () => clearInterval(id);
  }, [fps]);
  return now;
}

const CENTER: [number, number, number] = [MAP_WIDTH / 2, MAP_HEIGHT / 2, 0];
const smooth = () => ({
  transitionDuration: 600,
  transitionInterpolator: new LinearInterpolator(["target", "zoom"]),
});

export function LiveMap({ planes: livePlanes, events, focus, onAirportClick }: LiveMapProps) {
  const { ref, zoom: fitZoom } = useFitZoom();
  const reducedMotion = usePrefersReducedMotion();
  const generation = useMapGeneration();
  // Fresh layers for every fresh map; see useMapGeneration.
  // biome-ignore lint/correctness/useExhaustiveDependencies: rebuilt on purpose when the map remounts
  const base = useMemo(baseLayers, [generation]);
  const now = useNow(FPS);
  const [view, setView] = useState<ViewState>({ target: CENTER, zoom: 0 });
  const [size, setSize] = useState({ width: 0, height: 0 });
  const fitted = useRef(false);

  // Start at "whole US", and stay there when the window resizes until the visitor zooms.
  useEffect(() => {
    if (!fitted.current || view.zoom < fitZoom) setView({ target: CENTER, zoom: fitZoom });
    if (fitZoom !== 0) fitted.current = true;
  }, [fitZoom, view.zoom]);

  // Zoom to an airport when asked (from the map or the list), and ring it for a few
  // seconds so it's clear which one. Narrow maps zoom one step less, or the planes crowd it.
  const [highlight, setHighlight] = useState<{ code: string; until: number } | null>(null);
  const narrow = size.width > 0 && size.width < 600;
  useEffect(() => {
    if (!focus) return;
    const p = project(focus.lon, focus.lat);
    if (p)
      setView({
        target: [p[0], p[1], 0],
        zoom: fitZoom + (narrow ? 2 : 3),
        ...(reducedMotion ? {} : smooth()),
      });
    if (focus.code) setHighlight({ code: focus.code, until: Date.now() + 3500 });
  }, [focus, fitZoom, reducedMotion, narrow]);

  // A plain scroll wheel scrolls the page; zooming needs Ctrl or ⌘ (trackpad pinches send
  // Ctrl+wheel, so they still zoom). Otherwise the map, which fills most of the screen,
  // traps the wheel and visitors can't reach the airport list below it.
  const [wheelHint, setWheelHint] = useState(false);
  const [modKey, setModKey] = useState("Ctrl");
  useEffect(() => {
    if (/Mac|iPhone|iPad/.test(navigator.userAgent)) setModKey("⌘");
    const el = ref.current;
    if (!el) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const onWheel = (e: WheelEvent) => {
      if (e.ctrlKey || e.metaKey) return;
      e.stopPropagation(); // never reaches deck.gl, so the page scrolls normally
      setWheelHint(true);
      clearTimeout(timer);
      timer = setTimeout(() => setWheelHint(false), 1500);
    };
    el.addEventListener("wheel", onWheel, { capture: true });
    return () => {
      el.removeEventListener("wheel", onWheel, { capture: true });
      clearTimeout(timer);
    };
  }, [ref]);

  // deck.gl's event layer takes keyboard focus (arrow keys pan, + and - zoom). Name it for
  // screen readers, and show the keys while it has focus. It's added after mounting.
  const [mapFocused, setMapFocused] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const label = () => {
      for (const node of el.querySelectorAll("[tabindex]")) {
        if (node.getAttribute("role") === "application") continue;
        node.setAttribute("role", "application");
        node.setAttribute("aria-roledescription", "map");
        node.setAttribute(
          "aria-label",
          "Live map of airliners and airport delays. Arrow keys move the map, plus and minus zoom.",
        );
      }
    };
    label();
    const observer = new MutationObserver(label);
    observer.observe(el, { subtree: true, childList: true });
    const onFocusIn = (e: FocusEvent) =>
      setMapFocused((e.target as Element).getAttribute("role") === "application");
    const onFocusOut = () => setMapFocused(false);
    el.addEventListener("focusin", onFocusIn);
    el.addEventListener("focusout", onFocusOut);
    return () => {
      observer.disconnect();
      el.removeEventListener("focusin", onFocusIn);
      el.removeEventListener("focusout", onFocusOut);
    };
  }, [ref]);

  const level = view.zoom - fitZoom;
  const scale = 2 ** view.zoom;

  const airports = useMemo(() => {
    const byCode = new Map<string, AirportMark>();
    for (const e of events) {
      const position = project(e.lon, e.lat);
      if (!position || byCode.has(e.code)) continue; // events arrive most severe first
      byCode.set(e.code, { code: e.code, name: e.name, position, kind: e.kind });
    }
    return [...byCode.values()];
  }, [events]);

  const flagged = useMemo(() => new Set(airports.map((a) => a.code)), [airports]);

  const planes = useMemo(() => {
    const out: Plane[] = [];
    for (const plane of livePlanes) {
      const [lat, lon] = deadReckon(
        plane.lat,
        plane.lon,
        plane.speedKt,
        plane.track,
        (now - plane.reportedAt) / 1000,
      );
      const position = project(lon, lat);
      const angle = screenAngle(lat, lon, plane.track);
      if (position && angle !== null) out.push({ plane, position, angle });
    }
    return out;
  }, [livePlanes, now]);

  // Labels only for planes on screen, at most one per label-sized patch, so busy
  // airports stay readable and zoomed-in views stay fast.
  const labelled = useMemo(() => {
    if (level < LABELS_FROM || !size.width) return [];
    const [cx, cy] = view.target;
    return declutter(
      planes,
      (p) => {
        const x = (p.position[0] - cx) * scale + size.width / 2;
        const y = (p.position[1] - cy) * scale + size.height / 2;
        return x >= 0 && y >= 0 && x <= size.width && y <= size.height ? [x, y] : null;
      },
      { width: 84, height: 18 },
      MAX_LABELS,
    );
  }, [planes, level, size, scale, view.target]);

  const airportLabels = useMemo(() => {
    if (!size.width) return airports;
    const [cx, cy] = view.target;
    return declutter(
      airports,
      (a) => [
        (a.position[0] - cx) * scale + size.width / 2,
        (a.position[1] - cy) * scale + size.height / 2,
      ],
      { width: 34, height: 16 },
    );
  }, [airports, size, scale, view.target]);

  const silhouette = level >= SILHOUETTE_FROM;
  const planeSize = silhouette
    ? Math.min(28, 12 + 4 * (level - SILHOUETTE_FROM))
    : Math.max(5, Math.min(12, 11 * 2 ** fitZoom)); // up to 12 px on big maps
  const pulse = reducedMotion ? 0.4 : ((now / 1000) % 2) / 2;

  const layers = [
    ...base,
    new ScatterplotLayer<(typeof LANDMARKS)[number]>({
      id: "landmarks",
      data: level >= AIRPORTS_FROM ? LANDMARKS : [],
      coordinateSystem: CARTESIAN,
      getPosition: (a) => a.position,
      getRadius: 2.5,
      getFillColor: [120, 140, 176, 200],
      radiusUnits: "pixels",
    }),
    new TextLayer<(typeof LANDMARKS)[number]>({
      id: "landmark-codes",
      // Airports with a live disruption already carry a brighter label of their own.
      data: level >= AIRPORT_CODES_FROM ? LANDMARKS.filter((l) => !flagged.has(l.code)) : [],
      coordinateSystem: CARTESIAN,
      getPosition: (a) => a.position,
      getText: (a) => a.code,
      getSize: 11,
      getColor: [168, 184, 214, 235],
      getPixelOffset: [0, 11],
      fontFamily: "system-ui, sans-serif",
      outlineWidth: 2,
      outlineColor: [6, 10, 20, 255],
      fontSettings: { sdf: true },
    }),
    new ScatterplotLayer<AirportMark>({
      id: "status-glow",
      data: airports,
      coordinateSystem: CARTESIAN,
      getPosition: (a) => a.position,
      getRadius: (a) => (a.kind === "ground_stop" ? 16 : 12),
      getFillColor: (a) => [...STATUS_RGB[a.kind], 60],
      radiusUnits: "pixels",
    }),
    new ScatterplotLayer<AirportMark>({
      id: "status-pulse",
      data: airports.filter((a) => a.kind === "ground_stop"),
      coordinateSystem: CARTESIAN,
      getPosition: (a) => a.position,
      getRadius: 8 + pulse * 18,
      getLineColor: [...STATUS_RGB.ground_stop, Math.round(220 * (1 - pulse))],
      stroked: true,
      filled: false,
      lineWidthUnits: "pixels",
      getLineWidth: 1.5,
      radiusUnits: "pixels",
      updateTriggers: { getRadius: pulse, getLineColor: pulse },
    }),
    new IconLayer<Plane>({
      id: "planes",
      data: planes,
      coordinateSystem: CARTESIAN,
      getIcon: () => (silhouette ? AIRLINER : ARROW),
      getPosition: (p) => p.position,
      getAngle: (p) => p.angle,
      getSize: planeSize,
      sizeUnits: "pixels",
      getColor: silhouette ? [214, 226, 248, 235] : [196, 214, 245, 205],
      pickable: true,
      updateTriggers: { getIcon: silhouette, getPosition: now, getAngle: now },
    }),
    new TextLayer<Plane>({
      id: "plane-labels",
      data: labelled,
      coordinateSystem: CARTESIAN,
      getPosition: (p) => p.position,
      getText: (p) => p.plane.callsign ?? "",
      getSize: 10,
      getColor: [170, 186, 214, 230],
      getPixelOffset: [planeSize / 2 + 4, 0],
      getTextAnchor: "start",
      getAlignmentBaseline: "center",
      fontFamily: "system-ui, sans-serif",
      outlineWidth: 2,
      outlineColor: [6, 10, 20, 255],
      fontSettings: { sdf: true },
      updateTriggers: { getPosition: now, getPixelOffset: planeSize },
    }),
    // Each status has its own shape (as in the key below the map), so ground stops and
    // delay programs never differ by colour alone. A larger dark copy underneath outlines it.
    new IconLayer<AirportMark>({
      id: "status-outline",
      data: airports,
      coordinateSystem: CARTESIAN,
      getPosition: (a) => a.position,
      getIcon: (a) => STATUS_SHAPE[a.kind],
      getSize: 17,
      getColor: [6, 10, 20, 255],
      sizeUnits: "pixels",
    }),
    new IconLayer<AirportMark>({
      id: "status-dot",
      data: airports,
      coordinateSystem: CARTESIAN,
      getPosition: (a) => a.position,
      getIcon: (a) => STATUS_SHAPE[a.kind],
      getSize: 12,
      getColor: (a) => [...STATUS_RGB[a.kind], 255],
      sizeUnits: "pixels",
      pickable: true,
    }),
    new ScatterplotLayer<AirportMark>({
      id: "status-highlight",
      data:
        highlight && now < highlight.until ? airports.filter((a) => a.code === highlight.code) : [],
      coordinateSystem: CARTESIAN,
      getPosition: (a) => a.position,
      getRadius: 14 + 10 * pulse,
      getLineColor: [255, 255, 255, Math.round(230 * (1 - pulse))],
      stroked: true,
      filled: false,
      lineWidthUnits: "pixels",
      getLineWidth: 2,
      radiusUnits: "pixels",
      updateTriggers: { getRadius: pulse, getLineColor: pulse },
    }),
    new TextLayer<AirportMark>({
      id: "status-label",
      // One label per patch of screen, most serious first (the order events arrive in),
      // so nearby airports such as FLL and MIA don't print over each other.
      data: airportLabels,
      coordinateSystem: CARTESIAN,
      getPosition: (a) => a.position,
      getText: (a) => a.code,
      getSize: 11,
      getColor: [232, 236, 244, 255],
      getPixelOffset: [0, -16],
      fontFamily: "system-ui, sans-serif",
      fontWeight: 600,
      outlineWidth: 3,
      outlineColor: [6, 10, 20, 255],
      fontSettings: { sdf: true },
    }),
  ];

  const zoomBy = (delta: number) =>
    setView((v) => ({
      // From "whole US", zooming in heads for the most disrupted airport (events arrive
      // most serious first) rather than the middle of the country.
      target:
        delta > 0 && v.zoom - fitZoom <= 0.01 && airports[0]
          ? [airports[0].position[0], airports[0].position[1], 0]
          : v.target,
      zoom: Math.min(fitZoom + MAX_ZOOM_IN, Math.max(fitZoom, v.zoom + delta)),
      ...(reducedMotion
        ? {}
        : { transitionDuration: 250, transitionInterpolator: new LinearInterpolator(["zoom"]) }),
    }));
  const reset = () =>
    setView({ target: CENTER, zoom: fitZoom, ...(reducedMotion ? {} : smooth()) });

  const button =
    "grid size-8 place-items-center rounded-lg border border-white/10 bg-slate-950/80 text-slate-200 backdrop-blur transition hover:bg-slate-800 focus-visible:outline-2 focus-visible:outline-sky-300 disabled:cursor-not-allowed disabled:text-slate-500 disabled:hover:bg-slate-950/80";

  return (
    <div ref={ref} data-live-map className="absolute inset-0">
      <DeckGL
        key={generation}
        views={VIEW}
        viewState={view}
        onViewStateChange={({ viewState }) => {
          const v = viewState as ViewState;
          // Keep the map in reach: no zooming out past "whole US" or panning off the edge.
          const zoom = Math.min(fitZoom + MAX_ZOOM_IN, Math.max(fitZoom, v.zoom));
          const target: [number, number, number] = [
            Math.min(MAP_WIDTH, Math.max(0, v.target[0])),
            Math.min(MAP_HEIGHT, Math.max(0, v.target[1])),
            0,
          ];
          setView({ target: zoom <= fitZoom ? CENTER : target, zoom });
        }}
        onResize={({ width, height }) => setSize({ width, height })}
        layers={layers}
        pickingRadius={6}
        onClick={({ object, layer }) => {
          if (layer?.id === "status-dot" && object) onAirportClick((object as AirportMark).code);
        }}
        getCursor={({ isHovering, isDragging }) =>
          isDragging ? "grabbing" : isHovering ? "pointer" : "grab"
        }
        getTooltip={({ object, layer }) => {
          if (!object) return null;
          const style = {
            background: "rgba(10,15,28,0.95)",
            color: "#e8ecf4",
            fontSize: "12px",
            borderRadius: "8px",
            padding: "6px 8px",
          };
          if (layer?.id === "planes") {
            const p = (object as Plane).plane;
            return {
              html: `<b>${p.callsign ?? "Unknown"}</b>${p.type ? ` · ${p.type}` : ""}<br/>${p.altFt.toLocaleString("en-US")} ft · ${p.speedKt} kt`,
              style,
            };
          }
          if (layer?.id !== "status-dot") return null;
          const a = object as AirportMark;
          const kinds = events.filter((e) => e.code === a.code).map((e) => EVENT_LABELS[e.kind]);
          return {
            html: `<b>${a.code}</b>${a.name ? ` · ${a.name}` : ""}<br/>${kinds.join(", ")}`,
            style,
          };
        }}
      />
      <div className="absolute top-3 right-3 flex flex-col gap-1.5">
        <button
          type="button"
          className={button}
          onClick={() => zoomBy(1)}
          aria-label="Zoom in"
          disabled={level >= MAX_ZOOM_IN - 0.01}
        >
          +
        </button>
        <button
          type="button"
          className={button}
          onClick={() => zoomBy(-1)}
          aria-label="Zoom out"
          disabled={level <= 0.01}
        >
          −
        </button>
        {level > 0.01 && (
          <button type="button" className={`${button} w-auto px-2 text-[11px]`} onClick={reset}>
            Whole US
          </button>
        )}
      </div>
      {(wheelHint || mapFocused || level <= 0.01) && (
        <p
          aria-hidden={!wheelHint}
          className="pointer-events-none absolute top-3 left-3 rounded-full bg-slate-900/80 px-3 py-1 text-xs text-slate-200 ring-1 ring-white/10 sm:text-sm"
        >
          {wheelHint ? (
            `Hold ${modKey} and scroll to zoom`
          ) : mapFocused ? (
            "Arrow keys move · + and − zoom"
          ) : (
            <>
              <span className="pointer-coarse:hidden">
                {modKey} + scroll, pinch or + to zoom in
              </span>
              <span className="hidden pointer-coarse:inline">Pinch or + to zoom in</span>
            </>
          )}
        </p>
      )}
    </div>
  );
}
