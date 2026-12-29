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
    // A soft glow around the coast, matching the home page animation. Drawn first so the
    // land covers its inner half and it only shows outside the coastline.
    new GeoJsonLayer({
      id: "coast-glow",
      data: NATION,
      coordinateSystem: CARTESIAN,
      filled: false,
      stroked: true,
      getLineColor: [125, 190, 255, 40],
      // In map units, so it shrinks with the map on phones; capped when zoomed in.
      lineWidthUnits: "common",
      getLineWidth: 8,
      lineWidthMinPixels: 2,
      lineWidthMaxPixels: 6,
    }),
    new GeoJsonLayer({
      id: "land",
      data: NATION,
      coordinateSystem: CARTESIAN,
      filled: true,
      stroked: false,
      getFillColor: [15, 24, 44, 255],
    }),
    new PathLayer<number[][]>({
      id: "state-borders",
      data: (STATE_BORDERS as MultiLineString).coordinates,
      coordinateSystem: CARTESIAN,
      getPath: (path) => path as [number, number][],
      getColor: [110, 140, 190, 110],
      widthUnits: "pixels",
      getWidth: 0.8,
    }),
    // The coastline itself, on top of the state borders so it stays crisp.
    new GeoJsonLayer({
      id: "coast",
      data: NATION,
      coordinateSystem: CARTESIAN,
      filled: false,
      stroked: true,
      getLineColor: [150, 200, 255, 165],
      lineWidthUnits: "pixels",
      getLineWidth: 1.4,
    }),
  ];
}
