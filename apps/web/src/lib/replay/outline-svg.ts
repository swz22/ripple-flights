import { US_OUTLINE } from "./arcs";
import { MAP_HEIGHT, MAP_WIDTH } from "./projection";

/** Just the US outline, for small maps. Uses currentColor-free fixed tones. */
export function outlineSvg(): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${MAP_WIDTH} ${MAP_HEIGHT}"><path d="${US_OUTLINE}" fill="rgba(120,140,180,0.1)" stroke="rgba(120,140,180,0.45)" stroke-width="2"/></svg>`;
}
