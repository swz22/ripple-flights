"use client";

import { COORDINATE_SYSTEM, OrthographicView } from "@deck.gl/core";
import { GeoJsonLayer, PathLayer, ScatterplotLayer } from "@deck.gl/layers";
import DeckGL from "@deck.gl/react";
import type { MultiLineString } from "geojson";
import { useEffect, useMemo, useRef, useState } from "react";
import { feature, mesh } from "topojson-client";
import type { GeometryCollection, Topology } from "topojson-specification";
import statesTopology from "us-atlas/states-albers-10m.json";
import type { MapAirport } from "@/lib/replay/airports";
import { MAP_HEIGHT, MAP_WIDTH } from "@/lib/replay/projection";

const topology = statesTopology as unknown as Topology<{
  states: GeometryCollection;
  nation: GeometryCollection;
}>;
const NATION = feature(topology, topology.objects.nation);
const STATE_BORDERS = mesh(topology, topology.objects.states, (a, b) => a !== b);

const VIEW = new OrthographicView({ id: "map", controller: false });

const COLORS = {
  land: [14, 22, 40, 255],
  coast: [74, 96, 140, 200],
  stateBorder: [58, 76, 112, 130],
  airport: [150, 170, 205, 200],
} as const;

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

interface ReplayMapProps {
  airports: MapAirport[];
}

export function ReplayMap({ airports }: ReplayMapProps) {
  const { ref, zoom } = useFitZoom();

  const layers = useMemo(
    () => [
      new GeoJsonLayer({
        id: "land",
        data: NATION,
        coordinateSystem: COORDINATE_SYSTEM.CARTESIAN,
        filled: true,
        stroked: true,
        getFillColor: [...COLORS.land],
        getLineColor: [...COLORS.coast],
        lineWidthUnits: "pixels",
        getLineWidth: 1,
      }),
      new PathLayer<number[][]>({
        id: "state-borders",
        data: (STATE_BORDERS as MultiLineString).coordinates,
        coordinateSystem: COORDINATE_SYSTEM.CARTESIAN,
        getPath: (path) => path as [number, number][],
        getColor: [...COLORS.stateBorder],
        widthUnits: "pixels",
        getWidth: 0.6,
      }),
      new ScatterplotLayer<MapAirport>({
        id: "airports",
        data: airports,
        coordinateSystem: COORDINATE_SYSTEM.CARTESIAN,
        getPosition: (a) => a.position,
        getRadius: (a) => 0.6 + Math.sqrt(a.departures) * 0.09,
        radiusUnits: "common",
        getFillColor: [...COLORS.airport],
      }),
    ],
    [airports],
  );

  return (
    <div ref={ref} className="absolute inset-x-0 top-36 bottom-0 sm:top-32">
      <DeckGL
        views={VIEW}
        initialViewState={{ target: [MAP_WIDTH / 2, MAP_HEIGHT / 2, 0], zoom }}
        layers={layers}
        getCursor={() => "default"}
      />
    </div>
  );
}
