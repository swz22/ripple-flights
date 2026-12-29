"use client";

import { useEffect, useRef, useState } from "react";

/**
 * The replay map's camera. The map's drawing area never changes size when a delay chain
 * opens; only what the camera looks at changes, and it glides there instead of jumping.
 */

export interface CameraView {
  /** The map point shown at the centre of the drawing area. */
  target: [number, number];
  /** Zoom level: each step doubles the scale. */
  zoom: number;
}

/** A rectangle in screen pixels, relative to the map's drawing area. */
export interface Region {
  left: number;
  top: number;
  width: number;
  height: number;
}

/** A rectangle in map units. */
export interface Box {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

/** Space kept between the map and a panel covering part of it, in pixels. */
const PANEL_GAP = 16;

/**
 * The part of the drawing area a panel leaves uncovered. A panel to the right (desktop)
 * trims the right side; a panel along the bottom (phones) trims the bottom.
 */
export function uncoveredRegion(area: DOMRect, panel: DOMRect | null): Region {
  const full = { left: 0, top: 0, width: area.width, height: area.height };
  if (!panel) return full;
  const overlapsX = panel.left < area.right && panel.right > area.left;
  const overlapsY = panel.top < area.bottom && panel.bottom > area.top;
  if (!overlapsX || !overlapsY) return full;
  if (panel.left > area.left + area.width / 2) {
    return { ...full, width: Math.max(1, panel.left - area.left - PANEL_GAP) };
  }
  if (panel.top > area.top + area.height / 2) {
    return { ...full, height: Math.max(1, panel.top - area.top - PANEL_GAP) };
  }
  return full;
}

/**
 * The view that fits `box` inside `region`, with `margin` (a share of the region) left
 * around it, its zoom kept between `minZoom` and `maxZoom`.
 */
export function fitBox(
  box: Box,
  region: Region,
  area: { width: number; height: number },
  { margin = 0.04, minZoom = -Infinity, maxZoom = Infinity } = {},
): CameraView {
  const boxWidth = Math.max(1, box.maxX - box.minX);
  const boxHeight = Math.max(1, box.maxY - box.minY);
  const scale = Math.min(region.width / boxWidth, region.height / boxHeight) * (1 - 2 * margin);
  const zoom = Math.min(maxZoom, Math.max(minZoom, Math.log2(scale)));
  const k = 2 ** zoom;
  // Put the box's centre at the region's centre: shift the camera by the region's offset
  // from the middle of the drawing area, converted to map units.
  const offsetX = region.left + region.width / 2 - area.width / 2;
  const offsetY = region.top + region.height / 2 - area.height / 2;
  return {
    target: [(box.minX + box.maxX) / 2 - offsetX / k, (box.minY + box.maxY) / 2 - offsetY / k],
    zoom,
  };
}

/** Bounding box of some paths, in map units. */
export function boxOf(paths: [number, number][][]): Box | null {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const path of paths) {
    for (const [x, y] of path) {
      if (x < minX) minX = x;
      if (y < minY) minY = y;
      if (x > maxX) maxX = x;
      if (y > maxY) maxY = y;
    }
  }
  return Number.isFinite(minX) ? { minX, minY, maxX, maxY } : null;
}

const GLIDE_MS = 550;
const easeInOutCubic = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);

/**
 * Follows `goal`. When `moveKey` changes (a chain opened, closed or changed) the camera
 * glides to the goal; any other change, such as the window resizing, applies at once.
 * Visitors who ask for reduced motion always get the instant version.
 */
export function useCamera(goal: CameraView, moveKey: string, reducedMotion: boolean) {
  const [view, setView] = useState(goal);
  const viewRef = useRef(goal);
  const lastKey = useRef(moveKey);
  // True while a glide is running, so a goal that changes mid-glide (the chain panel is
  // measured a frame after it opens) is glided to as well, not jumped to.
  const gliding = useRef(false);
  const [gx, gy] = goal.target;
  const gz = goal.zoom;

  useEffect(() => {
    const to: CameraView = { target: [gx, gy], zoom: gz };
    const glide = (moveKey !== lastKey.current || gliding.current) && !reducedMotion;
    lastKey.current = moveKey;
    if (!glide) {
      gliding.current = false;
      viewRef.current = to;
      setView(to);
      return;
    }
    const from = viewRef.current;
    gliding.current = true;
    const start = performance.now();
    let frame = 0;
    const step = (now: number) => {
      const t = easeInOutCubic(Math.min(1, (now - start) / GLIDE_MS));
      const next: CameraView = {
        target: [
          from.target[0] + (to.target[0] - from.target[0]) * t,
          from.target[1] + (to.target[1] - from.target[1]) * t,
        ],
        zoom: from.zoom + (to.zoom - from.zoom) * t,
      };
      viewRef.current = next;
      setView(next);
      if (t < 1) frame = requestAnimationFrame(step);
      else gliding.current = false;
    };
    frame = requestAnimationFrame(step);
    // A new goal mid-glide starts a fresh glide from wherever the camera is now.
    return () => cancelAnimationFrame(frame);
  }, [gx, gy, gz, moveKey, reducedMotion]);

  return view;
}
