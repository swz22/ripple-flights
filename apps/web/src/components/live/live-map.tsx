"use client";

import { IconLayer, ScatterplotLayer, TextLayer } from "@deck.gl/layers";
import DeckGL from "@deck.gl/react";
import { useEffect, useMemo, useState } from "react";
import {
  baseLayers,
  CARTESIAN,
  MAP_VIEW,
  useFitZoom,
  usePrefersReducedMotion,
} from "@/components/map/us-base";
import type { AircraftColumns } from "@/lib/live/aircraft";
import { type AirportEvent, EVENT_LABELS } from "@/lib/live/faa";
import { deadReckon, screenAngle } from "@/lib/live/motion";
import { MAP_HEIGHT, MAP_WIDTH, project } from "@/lib/replay/projection";
import { STATUS_RGB } from "./status";

/** Redraws per second. Planes move about a pixel every 15 s at this scale. */
const FPS = 4;

const PLANE_ICON = {
  url:
    "data:image/svg+xml;base64," +
    btoa(
      '<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32" viewBox="0 0 32 32"><path d="M16 2 L22 26 L16 21 L10 26 Z" fill="#fff"/></svg>',
    ),
  width: 32,
  height: 32,
  mask: true,
};

interface Plane {
  index: number;
  position: [number, number];
  angle: number;
}

interface AirportMark {
  code: string;
  name: string | null;
  position: [number, number];
  kind: AirportEvent["kind"];
}

interface LiveMapProps {
  aircraft: { fetchedAt: number; columns: AircraftColumns } | null;
  events: AirportEvent[];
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

export function LiveMap({ aircraft, events }: LiveMapProps) {
  const { ref, zoom } = useFitZoom();
  const reducedMotion = usePrefersReducedMotion();
  const base = useMemo(baseLayers, []);
  const now = useNow(FPS);

  // One mark per airport: its most severe event.
  const airports = useMemo(() => {
    const byCode = new Map<string, AirportMark>();
    for (const e of events) {
      const position = project(e.lon, e.lat);
      if (!position || byCode.has(e.code)) continue; // events arrive most severe first
      byCode.set(e.code, { code: e.code, name: e.name, position, kind: e.kind });
    }
    return [...byCode.values()];
  }, [events]);

  const planes = useMemo(() => {
    if (!aircraft) return [];
    const c = aircraft.columns;
    const out: Plane[] = [];
    for (let i = 0; i < c.hex.length; i++) {
      const reportedAt = aircraft.fetchedAt - c.age[i] * 1000;
      const [lat, lon] = deadReckon(
        c.lat[i],
        c.lon[i],
        c.speed[i],
        c.track[i],
        (now - reportedAt) / 1000,
      );
      const position = project(lon, lat);
      const angle = screenAngle(lat, lon, c.track[i]);
      if (position && angle !== null) out.push({ index: i, position, angle });
    }
    return out;
  }, [aircraft, now]);

  const pulse = reducedMotion ? 0.4 : ((now / 1000) % 2) / 2;

  const layers = [
    ...base,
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
      getIcon: () => PLANE_ICON,
      getPosition: (p) => p.position,
      getAngle: (p) => p.angle,
      // Smaller arrows on smaller maps, so phones aren't carpeted in planes.
      getSize: Math.max(5, Math.min(10, 10 * 2 ** zoom)),
      sizeUnits: "pixels",
      getColor: [196, 214, 245, 205],
      pickable: true,
      updateTriggers: { getPosition: now, getAngle: now, getSize: zoom },
    }),
    new ScatterplotLayer<AirportMark>({
      id: "status-dot",
      data: airports,
      coordinateSystem: CARTESIAN,
      getPosition: (a) => a.position,
      getRadius: 4,
      getFillColor: (a) => [...STATUS_RGB[a.kind], 255],
      getLineColor: [6, 10, 20, 255],
      stroked: true,
      lineWidthUnits: "pixels",
      getLineWidth: 1.5,
      radiusUnits: "pixels",
      pickable: true,
    }),
    new TextLayer<AirportMark>({
      id: "status-label",
      data: airports,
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

  return (
    <div ref={ref} className="absolute inset-0">
      <DeckGL
        views={MAP_VIEW}
        initialViewState={{ target: [MAP_WIDTH / 2, MAP_HEIGHT / 2, 0], zoom }}
        layers={layers}
        pickingRadius={6}
        getCursor={({ isHovering }) => (isHovering ? "pointer" : "default")}
        getTooltip={({ object, layer }) => {
          if (!object) return null;
          const style = {
            background: "rgba(10,15,28,0.95)",
            color: "#e8ecf4",
            fontSize: "12px",
            borderRadius: "8px",
            padding: "6px 8px",
          };
          if (layer?.id === "planes" && aircraft) {
            const c = aircraft.columns;
            const i = (object as Plane).index;
            return {
              html: `<b>${c.callsign[i] ?? "Unknown"}</b>${c.type[i] ? ` · ${c.type[i]}` : ""}<br/>${c.alt[i].toLocaleString("en-US")} ft · ${c.speed[i]} kt`,
              style,
            };
          }
          const a = object as AirportMark;
          const kinds = events.filter((e) => e.code === a.code).map((e) => EVENT_LABELS[e.kind]);
          return {
            html: `<b>${a.code}</b>${a.name ? ` · ${a.name}` : ""}<br/>${kinds.join(", ")}`,
            style,
          };
        }}
      />
    </div>
  );
}
