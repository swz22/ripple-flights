"use client";

import { COORDINATE_SYSTEM, OrthographicView } from "@deck.gl/core";
import { GeoJsonLayer, PathLayer } from "@deck.gl/layers";
import type { MultiLineString } from "geojson";
import { useEffect, useRef, useState } from "react";
import { feature, mesh } from "topojson-client";
import type { GeometryCollection, Topology } from "topojson-specification";
import statesTopology from "us-atlas/states-albers-10m.json";
import { MAP_HEIGHT, MAP_WIDTH } from "@/lib/replay/projection";

/** Shared pieces of the dark US map used by the replay and the live map. */

const topology = statesTopology as unknown as Topology<{
  states: GeometryCollection;
  nation: GeometryCollection;
}>;
const NATION = feature(topology, topology.objects.nation);
const STATE_BORDERS = mesh(topology, topology.objects.states, (a, b) => a !== b);

export const MAP_VIEW = new OrthographicView({ id: "map", controller: false });
export const CARTESIAN = COORDINATE_SYSTEM.CARTESIAN;

/** True when the visitor has asked their device to reduce motion. */
export function usePrefersReducedMotion() {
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

/**
 * A number that changes every time the map comes (back) into view. Next.js keeps
 * recently visited pages alive in the background and switches their effects off; when
 * the visitor returns, deck.gl starts a fresh drawing engine, and layers built for the
 * old one fail. Keying the map and its layers on this number rebuilds them cleanly.
 */
export function useMapGeneration() {
  const [generation, setGeneration] = useState(0);
  useEffect(() => {
    // Runs on first mount and again whenever a hidden page is shown again.
    setGeneration((g) => g + 1);
  }, []);
  return generation;
}

/** Zoom that fits the whole map inside the container with a small margin. */
export function useFitZoom() {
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

/**
 * Land and state borders. Built per map, because a deck.gl layer can only belong to one
 * map: Next.js keeps the previous day's page alive (hidden) when switching days.
 */
export function baseLayers() {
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
