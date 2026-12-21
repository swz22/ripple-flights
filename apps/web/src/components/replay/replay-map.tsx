"use client";

import { COORDINATE_SYSTEM, OrthographicView, type PickingInfo } from "@deck.gl/core";
import { GeoJsonLayer, PathLayer, ScatterplotLayer } from "@deck.gl/layers";
import DeckGL from "@deck.gl/react";
import type { MultiLineString } from "geojson";
import { useEffect, useMemo, useRef, useState } from "react";
import { feature, mesh } from "topojson-client";
import type { GeometryCollection, Topology } from "topojson-specification";
import statesTopology from "us-atlas/states-albers-10m.json";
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

const topology = statesTopology as unknown as Topology<{
  states: GeometryCollection;
  nation: GeometryCollection;
}>;
const NATION = feature(topology, topology.objects.nation);
const STATE_BORDERS = mesh(topology, topology.objects.states, (a, b) => a !== b);

const VIEW = new OrthographicView({ id: "map", controller: false });
const CARTESIAN = COORDINATE_SYSTEM.CARTESIAN;

/** How long a ripple trail stays bright after the plane lands, in minutes. */
const TRAIL_FADE_MIN = 120;
/** Faint permanent trace, so the day's whole fan-out stays visible. */
const TRAIL_FLOOR_ALPHA = 22;
/** Ripple legs that passed on less than this are drawn faintly, so big chains stand out. */
const MINOR_CARRIED_MIN = 15;

/** True when the visitor has asked their device to reduce motion. */
function usePrefersReducedMotion() {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    const query = window.matchMedia("(prefers-reduced-motion: reduce)");
    setReduced(query.matches);
    const onChange = () => setReduced(query.matches);
    query.addEventListener("change", onChange);
    return () => query.removeEventListener("change", onChange);
  }, []);
  return reduced;
}

/** Zoom that fits the whole map inside the container with a small margin. */
function useFitZoom() {
  const ref = useRef<HTMLDivElement>(null);
  const [zoom, setZoom] = useState(0);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const observer = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect;
      if (width && height) {
        setZoom(Math.log2(Math.min(width / MAP_WIDTH, height / MAP_HEIGHT) * 0.96));
      }
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  return { ref, zoom };
}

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

/**
 * Land and state borders. Built per map, because a deck.gl layer can only belong to one
 * map: Next.js keeps the previous day's page alive (hidden) when switching days.
 */
function baseLayers() {
  return [
    new GeoJsonLayer({
      id: "land",
      data: NATION,
      coordinateSystem: CARTESIAN,
      filled: true,
      stroked: true,
      getFillColor: [14, 22, 40, 255],
      getLineColor: [74, 96, 140, 190],
      lineWidthUnits: "pixels",
      getLineWidth: 1,
    }),
    new PathLayer<number[][]>({
      id: "state-borders",
      data: (STATE_BORDERS as MultiLineString).coordinates,
      coordinateSystem: CARTESIAN,
      getPath: (path) => path as [number, number][],
      getColor: [58, 76, 112, 120],
      widthUnits: "pixels",
      getWidth: 0.6,
    }),
  ];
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
      color: dim(delayColor(f.arrDelay, late ? 235 : 105), dimmed),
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
  const { ref, zoom } = useFitZoom();
  const reducedMotion = usePrefersReducedMotion();
  const base = useMemo(baseLayers, []);

  const highlight = useMemo(() => {
    if (!selected) return [];
    return selected.flatMap((i) => {
      const f = model.byIndex.get(i);
      return f ? [{ index: i, path: curvePath(f.from, f.control, f.to, 1) }] : [];
    });
  }, [model, selected]);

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
        getRadius: (a) => (a.active ? 1.6 : 1),
        getFillColor: (a) => (a.active ? delayColor(a.delay, 230) : [90, 108, 140, 140]),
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
        getRadius: 1.4,
        radiusUnits: "pixels",
        pickable: true,
        updateTriggers: { getPosition: time, getFillColor: [time, dimmed] },
      }),
    ];
  }, [model, time, selected, highlight, reducedMotion, base]);

  return (
    <div
      ref={ref}
      className="absolute inset-x-0 top-36 h-64 sm:top-32 sm:bottom-32 sm:h-auto sm:portrait:bottom-80 lg:landscape:right-72 [@media(max-height:500px)]:top-20 [@media(max-height:500px)]:bottom-28"
    >
      <DeckGL
        views={VIEW}
        initialViewState={{ target: [MAP_WIDTH / 2, MAP_HEIGHT / 2, 0], zoom }}
        layers={layers}
        pickingRadius={8}
        onClick={(info: PickingInfo<Plane | Trail>) => onSelect(info.object?.index ?? null)}
        getCursor={({ isHovering }) => (isHovering ? "pointer" : "default")}
      />
    </div>
  );
}
