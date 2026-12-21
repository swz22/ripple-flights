export type RGBA = [number, number, number, number];

/** Delay (minutes) to color stops: calm blue -> amber -> orange -> red. */
const STOPS: [number, [number, number, number]][] = [
  [0, [148, 178, 230]],
  [15, [251, 191, 36]],
  [45, [249, 115, 22]],
  [90, [239, 68, 68]],
  [180, [190, 24, 93]],
];

export function delayColor(minutes: number, alpha = 255): RGBA {
  const m = Math.max(0, minutes);
  for (let i = 1; i < STOPS.length; i++) {
    const [hi, hiColor] = STOPS[i];
    if (m <= hi) {
      const [lo, loColor] = STOPS[i - 1];
      const t = (m - lo) / (hi - lo);
      return [
        Math.round(loColor[0] + (hiColor[0] - loColor[0]) * t),
        Math.round(loColor[1] + (hiColor[1] - loColor[1]) * t),
        Math.round(loColor[2] + (hiColor[2] - loColor[2]) * t),
        alpha,
      ];
    }
  }
  const last = STOPS[STOPS.length - 1][1];
  return [last[0], last[1], last[2], alpha];
}
