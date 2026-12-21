"use client";

import { COORDINATE_SYSTEM, OrthographicView } from "@deck.gl/core";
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
const TRAIL_FADE_MIN = 150;
/** Faint permanent trace, so the day's whole fan-out stays visible. */
const TRAIL_FLOOR_ALPHA = 36;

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
        setZoom(Math.log2(Math.min(width / MAP_WIDTH, height / MAP_HEIGHT) * 0.94));
      }
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  return { ref, zoom };
}

interface Plane {
  position: [number, number];
  color: RGBA;
}

interface Trail {
  path: [number, number][];
  color: RGBA;
  width: number;
}

interface AirportDot {
  position: [number, number];
  delay: number;
  active: boolean;
}

const staticLayers = [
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

function planesAt(flights: ModelFlight[], time: number): Plane[] {
  const planes: Plane[] = [];
  for (const f of flights) {
    const t = progress(f, time);
    if (t === null) continue;
    const late = f.arrDelay >= 15;
    planes.push({
      position: pointOnCurve(f.from, f.control, f.to, t),
      color: delayColor(f.arrDelay, late ? 235 : 110),
    });
  }
  return planes;
}

function trailsAt(ripple: RippleLeg[], time: number): Trail[] {
  const trails: Trail[] = [];
  for (const leg of ripple) {
    if (time < leg.dep) continue;
    const flown = time >= leg.arr ? 1 : (time - leg.dep) / (leg.arr - leg.dep);
    const sinceLanding = Math.max(0, time - leg.arr);
    const alpha = Math.max(TRAIL_FLOOR_ALPHA, 230 * (1 - sinceLanding / TRAIL_FADE_MIN));
    trails.push({
      path: curvePath(leg.from, leg.control, leg.to, flown),
      color: delayColor(Math.max(leg.arrDelay, leg.carried), alpha),
      width: 1 + Math.min(2, leg.carried / 60),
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
}

export function ReplayMap({ model, time }: ReplayMapProps) {
  const { ref, zoom } = useFitZoom();

  const layers = useMemo(() => {
    const airports = airportsAt(model, time);
    const source = model.airportPositions[model.sourceIndex];
    const pulse = (time % 30) / 30;
    return [
      ...staticLayers,
      new ScatterplotLayer<AirportDot>({
        id: "airport-glow",
        data: airports.filter((a) => a.active && a.delay >= 15),
        coordinateSystem: CARTESIAN,
        getPosition: (a) => a.position,
        getRadius: (a) => 4 + Math.min(14, a.delay / 8),
        getFillColor: (a) => delayColor(a.delay, 45),
        radiusUnits: "common",
        updateTriggers: { getRadius: time, getFillColor: time },
      }),
      new PathLayer<Trail>({
        id: "ripple-trails",
        data: trailsAt(model.ripple, time),
        coordinateSystem: CARTESIAN,
        getPath: (t) => t.path,
        getColor: (t) => t.color,
        getWidth: (t) => t.width,
        widthUnits: "pixels",
        capRounded: true,
        jointRounded: true,
        updateTriggers: { getPath: time, getColor: time },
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
        data: planesAt(model.flights, time),
        coordinateSystem: CARTESIAN,
        getPosition: (p) => p.position,
        getFillColor: (p) => p.color,
        getRadius: 1.4,
        radiusUnits: "pixels",
        updateTriggers: { getPosition: time, getFillColor: time },
      }),
    ];
  }, [model, time]);

  return (
    <div ref={ref} className="absolute inset-x-0 top-36 bottom-36 sm:top-32 sm:bottom-32">
      <DeckGL
        views={VIEW}
        initialViewState={{ target: [MAP_WIDTH / 2, MAP_HEIGHT / 2, 0], zoom }}
        layers={layers}
        getCursor={() => "default"}
      />
    </div>
  );
}
