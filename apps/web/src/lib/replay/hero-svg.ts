import { rippleArcs, US_BORDERS, US_OUTLINE } from "./arcs";
import { MAP_HEIGHT, MAP_WIDTH } from "./projection";
import type { ReplayDay } from "./types";

/** Seconds the whole day takes to draw. */
const DRAW_SECONDS = 6.5;

// Animation lives inside the file, so it plays when the SVG is shown as an <img>.
const STYLE = `
.a{fill:none;stroke-linecap:round;stroke-opacity:.6;stroke-width:1.1;stroke-dasharray:1;stroke-dashoffset:1;animation:d 1.6s ease-out forwards}
@keyframes d{to{stroke-dashoffset:0}}
.s{transform-box:fill-box;transform-origin:center;animation:p 2.4s ease-out infinite}
@keyframes p{from{transform:scale(1);opacity:.9}to{transform:scale(4);opacity:0}}
@media (prefers-reduced-motion:reduce){.a{animation:none;stroke-dashoffset:0}.s{animation:none}}`;

/** The day's delay arcs drawing outward from the source airport, as a standalone SVG. */
export function heroSvg(day: ReplayDay): string {
  const { arcs, source } = rippleArcs(day);
  const paths = arcs
    .map(
      (a) =>
        `<path class="a" pathLength="1" d="${a.d}" stroke="${a.color}" style="animation-delay:${(a.at * DRAW_SECONDS).toFixed(2)}s"/>`,
    )
    .join("");
  const ring = source
    ? `<circle class="s" cx="${source[0].toFixed(1)}" cy="${source[1].toFixed(1)}" r="5" fill="none" stroke="#fb923c" stroke-width="1.5"/><circle cx="${source[0].toFixed(1)}" cy="${source[1].toFixed(1)}" r="3" fill="#fb923c"/>`
    : "";
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${MAP_WIDTH} ${MAP_HEIGHT}"><style>${STYLE}</style>` +
    `<path d="${US_OUTLINE}" fill="#0e1628" stroke="#4a608c" stroke-opacity=".75" stroke-width=".8"/>` +
    `<path d="${US_BORDERS}" fill="none" stroke="#3a4c70" stroke-opacity=".5" stroke-width=".5"/>` +
    `${paths}${ring}</svg>`
  );
}

/** Just the US outline, for small maps. Uses currentColor-free fixed tones. */
export function outlineSvg(): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${MAP_WIDTH} ${MAP_HEIGHT}"><path d="${US_OUTLINE}" fill="rgba(120,140,180,0.1)" stroke="rgba(120,140,180,0.45)" stroke-width="2"/></svg>`;
}
