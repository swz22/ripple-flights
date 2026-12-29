"use client";

import type { PickingInfo } from "@deck.gl/core";
import { PathLayer, ScatterplotLayer } from "@deck.gl/layers";
import DeckGL from "@deck.gl/react";
import { useEffect, useLayoutEffect, useMemo, useState } from "react";
import {
  baseLayers,
  CARTESIAN,
  MAP_VIEW,
  useMapGeneration,
  usePrefersReducedMotion,
} from "@/components/map/us-base";
import { delayColor, type RGBA } from "@/lib/replay/colors";
import {
  binAt,
  curvePath,
  type ModelFlight,
  pointOnCurve,
  progress,
  type ReplayModel,
  type RippleLeg,
  sliceCurve,
} from "@/lib/replay/model";
import { MAP_HEIGHT, MAP_WIDTH } from "@/lib/replay/projection";
import { boxOf, type CameraView, fitBox, type Region, uncoveredRegion, useCamera } from "./camera";

const WHOLE_MAP = { minX: 0, minY: 0, maxX: MAP_WIDTH, maxY: MAP_HEIGHT };

const FADE = "transparent, black 48px, black calc(100% - 48px), transparent";
const EDGE_FADE = {
  maskImage: `linear-gradient(to right, ${FADE}), linear-gradient(to bottom, ${FADE})`,
  maskComposite: "intersect",
  WebkitMaskImage: `linear-gradient(to right, ${FADE}), linear-gradient(to bottom, ${FADE})`,
  WebkitMaskComposite: "source-in",
} as const;

/** Size of the map's drawing area, kept up to date as the window changes. */
function useAreaSize() {
  const [size, setSize] = useState({ width: 0, height: 0 });
  const [el, ref] = useState<HTMLDivElement | null>(null);
  useLayoutEffect(() => {
    if (!el) return;
    const observer = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect;
      if (width && height) setSize({ width, height });
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, [el]);
  return { ref, el, size };
}

/** How long a ripple trail stays bright after the plane lands, in minutes. */
const TRAIL_FADE_MIN = 120;
/** Faint permanent trace, so the day's whole fan-out stays visible. */
const TRAIL_FLOOR_ALPHA = 22;
/** Ripple legs that passed on less than this are drawn faintly, so big chains stand out. */
const MINOR_CARRIED_MIN = 15;

interface Plane {
  index: number;
  position: [number, number];
  color: RGBA;
}

interface Trail {
  index: number;
  path: [number, number][];
  color: RGBA;
  width: number;
}

interface AirportDot {
  position: [number, number];
  delay: number;
  active: boolean;
}

const dim = (color: RGBA, on: boolean): RGBA =>
  on ? [color[0], color[1], color[2], Math.round(color[3] * 0.25)] : color;

function planesAt(flights: ModelFlight[], time: number, dimmed: boolean): Plane[] {
  const planes: Plane[] = [];
  for (const f of flights) {
    const t = progress(f, time);
    if (t === null) continue;
    const late = f.arrDelay >= 15;
    planes.push({
      index: f.index,
      position: pointOnCurve(f.from, f.control, f.to, t),
      color: dim(delayColor(f.arrDelay, late ? 240 : 175), dimmed),
    });
  }
  return planes;
}

function trailsAt(ripple: RippleLeg[], time: number, dimmed: boolean): Trail[] {
  const trails: Trail[] = [];
  for (const leg of ripple) {
    if (time < leg.dep) continue;
    const flown = time >= leg.arr ? 1 : (time - leg.dep) / (leg.arr - leg.dep);
    const sinceLanding = Math.max(0, time - leg.arr);
    const minor = leg.chainPosition > 0 && leg.carried < MINOR_CARRIED_MIN;
    const peak = minor ? 90 : 230;
    const floor = minor ? 10 : TRAIL_FLOOR_ALPHA;
    const alpha = Math.max(floor, peak * (1 - sinceLanding / TRAIL_FADE_MIN));
    trails.push({
      index: leg.index,
      path: sliceCurve(leg.curve, flown),
      color: dim(delayColor(Math.max(leg.arrDelay, leg.carried), alpha), dimmed),
      width: minor ? 0.8 : 1 + Math.min(2, leg.carried / 60),
    });
  }
  return trails;
}

function airportsAt(model: ReplayModel, time: number): AirportDot[] {
  const bin = binAt(model, time);
  const dots: AirportDot[] = [];
  model.airportPositions.forEach((position, i) => {
    if (!position) return;
    const departures = model.airportDepartures[i][bin] ?? 0;
    dots.push({ position, delay: model.airportDelay[i][bin] ?? 0, active: departures > 0 });
  });
  return dots;
}

interface ReplayMapProps {
  model: ReplayModel;
  time: number;
  /** Flights in the selected chain, highlighted on the map. */
  selected: number[] | null;
  onSelect: (flightIndex: number | null) => void;
}

export function ReplayMap({ model, time, selected, onSelect }: ReplayMapProps) {
  const { ref, el, size } = useAreaSize();
  const reducedMotion = usePrefersReducedMotion();
  const generation = useMapGeneration();
  // Fresh layers for every fresh map; see useMapGeneration.
  // biome-ignore lint/correctness/useExhaustiveDependencies: rebuilt on purpose when the map remounts
  const base = useMemo(baseLayers, [generation]);

  const highlight = useMemo(() => {
    if (!selected) return [];
    return selected.flatMap((i) => {
      const f = model.byIndex.get(i);
      return f ? [{ index: i, path: curvePath(f.from, f.control, f.to, 1) }] : [];
    });
  }, [model, selected]);

  // The part of the map the chain panel leaves uncovered, measured once it is on screen.
  const [region, setRegion] = useState<Region | null>(null);
  // biome-ignore lint/correctness/useExhaustiveDependencies: re-measured when the chain or the area changes
  useLayoutEffect(() => {
    if (!el) return;
    const panel = selected ? document.querySelector("[data-chain-panel]") : null;
    setRegion(uncoveredRegion(el.getBoundingClientRect(), panel?.getBoundingClientRect() ?? null));
  }, [el, selected, size]);

  const goal: CameraView = useMemo(() => {
    if (!size.width) return { target: [MAP_WIDTH / 2, MAP_HEIGHT / 2], zoom: 0 };
    const full = { left: 0, top: 0, ...size };
    const area = region ?? full;
    const wholeMap = fitBox(WHOLE_MAP, area, size, { margin: 0.02 });
    const chain = boxOf(highlight.map((h) => h.path));
    if (!chain) return wholeMap;
    // Frame the selected chain where the panel doesn't cover it: never further out than
    // the whole map, and never more than twice the normal scale, so you keep your bearings.
    const normalZoom = fitBox(WHOLE_MAP, full, size, { margin: 0.02 }).zoom;
    return fitBox(chain, area, size, {
      margin: 0.12,
      minZoom: wholeMap.zoom,
      maxZoom: normalZoom + 1,
    });
  }, [region, size, highlight]);
  const view = useCamera(goal, selected ? selected.join(",") : "", reducedMotion);

  // The map can't be used from the keyboard (the "Hit hardest" rows open chains instead),
  // so keep deck.gl's focusable event layer out of the Tab order rather than leave an
  // empty stop. deck.gl adds it a moment after mounting, so watch for it.
  useEffect(() => {
    if (!el) return;
    const untab = () => {
      for (const node of el.querySelectorAll("[tabindex]")) {
        if (node.getAttribute("tabindex") !== "-1") node.setAttribute("tabindex", "-1");
      }
    };
    untab();
    const observer = new MutationObserver(untab);
    observer.observe(el, {
      subtree: true,
      childList: true,
      attributes: true,
      attributeFilter: ["tabindex"],
    });
    return () => observer.disconnect();
  }, [el]);

  const layers = useMemo(() => {
    const dimmed = selected !== null;
    const airports = airportsAt(model, time);
    const source = model.airportPositions[model.sourceIndex];
    // A steady ring instead of a pulsing one when reduced motion is requested.
    const pulse = reducedMotion ? 0.35 : (time % 30) / 30;
    return [
      ...base,
      new ScatterplotLayer<AirportDot>({
        id: "airport-glow",
        data: airports.filter((a) => a.active && a.delay >= 15),
        coordinateSystem: CARTESIAN,
        getPosition: (a) => a.position,
        getRadius: (a) => 4 + Math.min(14, a.delay / 8),
        getFillColor: (a) => dim(delayColor(a.delay, 45), dimmed),
        radiusUnits: "common",
        updateTriggers: { getRadius: time, getFillColor: [time, dimmed] },
      }),
      new PathLayer<Trail>({
        id: "ripple-trails",
        data: trailsAt(model.ripple, time, dimmed),
        coordinateSystem: CARTESIAN,
        getPath: (t) => t.path,
        getColor: (t) => t.color,
        getWidth: (t) => t.width,
        widthUnits: "pixels",
        capRounded: true,
        jointRounded: true,
        pickable: true,
        updateTriggers: { getPath: time, getColor: [time, dimmed] },
      }),
      new PathLayer<{ index: number; path: [number, number][] }>({
        id: "selected-chain",
        data: highlight,
        coordinateSystem: CARTESIAN,
        getPath: (h) => h.path,
        getColor: [255, 255, 255, 235],
        getWidth: 2.5,
        widthUnits: "pixels",
        capRounded: true,
        jointRounded: true,
      }),
      new ScatterplotLayer<AirportDot>({
        id: "airports",
        data: airports,
        coordinateSystem: CARTESIAN,
        getPosition: (a) => a.position,
        getRadius: (a) => (a.active ? 1.8 : 1.2),
        getFillColor: (a) => (a.active ? delayColor(a.delay, 240) : [120, 140, 175, 190]),
        radiusUnits: "common",
        updateTriggers: { getRadius: time, getFillColor: time },
      }),
      ...(source
        ? [
            new ScatterplotLayer({
              id: "source-pulse",
              data: [source],
              coordinateSystem: CARTESIAN,
              getPosition: (p: [number, number]) => p,
              getRadius: 6 + pulse * 18,
              getLineColor: [251, 146, 60, Math.round(200 * (1 - pulse))],
              stroked: true,
              filled: false,
              lineWidthUnits: "pixels",
              getLineWidth: 1.5,
              radiusUnits: "common",
              updateTriggers: { getRadius: time, getLineColor: time },
            }),
          ]
        : []),
      new ScatterplotLayer<Plane>({
        id: "planes",
        data: planesAt(model.flights, time, dimmed),
        coordinateSystem: CARTESIAN,
        getPosition: (p) => p.position,
        getFillColor: (p) => p.color,
        // In map units so planes shrink with the map on phones, within readable limits.
        getRadius: 2.1,
        radiusUnits: "common",
        radiusMinPixels: 1.2,
        radiusMaxPixels: 1.9,
        pickable: true,
        updateTriggers: { getPosition: time, getFillColor: [time, dimmed] },
      }),
    ];
  }, [model, time, selected, highlight, reducedMotion, base]);

  return (
    <div
      ref={ref}
      // Zoomed in on a chain, the map runs past its area: fade the edges instead of
      // cutting them off in a hard line.
      style={selected ? EDGE_FADE : undefined}
      // Desktop: centred between the side columns (top to bottom too, on screens tall
      // enough for the story to sit in the left column). This area never changes size
      // when a chain opens; the camera moves instead, so nothing on the page jumps.
      className="absolute inset-x-0 top-36 h-64 sm:top-52 sm:bottom-32 sm:h-auto sm:portrait:bottom-80 lg:landscape:inset-x-72 desk-short:top-48 desk-short:bottom-24 desk:top-2 desk:bottom-28 [@media(max-height:500px)]:top-20 [@media(max-height:500px)]:bottom-28"
    >
      <DeckGL
        key={generation}
        views={MAP_VIEW}
        viewState={{ target: [view.target[0], view.target[1], 0], zoom: view.zoom }}
        layers={layers}
        pickingRadius={8}
        onClick={(info: PickingInfo<Plane | Trail>) => onSelect(info.object?.index ?? null)}
        getCursor={({ isHovering }) => (isHovering ? "pointer" : "default")}
      />
    </div>
  );
}
