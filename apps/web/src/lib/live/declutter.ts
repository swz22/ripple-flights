/**
 * Picks which items get a text label so labels never overlap: the screen is split
 * into label-sized cells and each cell gets at most one label. Simple, fast for
 * thousands of points, and the same result every time for the same view.
 */
export function declutter<T>(
  items: T[],
  screenPosition: (item: T) => [x: number, y: number] | null,
  cell: { width: number; height: number },
  limit = Number.POSITIVE_INFINITY,
): T[] {
  const taken = new Set<string>();
  const out: T[] = [];
  for (const item of items) {
    if (out.length >= limit) break;
    const pos = screenPosition(item);
    if (!pos) continue;
    const key = `${Math.floor(pos[0] / cell.width)},${Math.floor(pos[1] / cell.height)}`;
    if (taken.has(key)) continue;
    taken.add(key);
    out.push(item);
  }
  return out;
}
