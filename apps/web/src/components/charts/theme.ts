/**
 * Chart colours for light and dark. Checked with the palette validator:
 * - emphasis blue vs. context gray pass colour-blind separation and the 3:1 contrast
 *   target on the chart surface in both modes;
 * - the sequential ramp is one hue, light to dark; in dark mode it runs the other way,
 *   so "near zero" fades into the dark surface instead of glowing.
 */
export interface ChartTheme {
  mode: "light" | "dark";
  surface: string;
  textPrimary: string;
  textSecondary: string;
  grid: string;
  axis: string;
  emphasis: string;
  context: string;
  /** Low -> high magnitude. */
  sequential: string[];
  tooltipBg: string;
  tooltipBorder: string;
}

export const LIGHT: ChartTheme = {
  mode: "light",
  surface: "#ffffff",
  textPrimary: "#0b1220",
  textSecondary: "#5b6478",
  grid: "#e7e9ee",
  axis: "#c2c7d0",
  emphasis: "#257de0",
  context: "#8a93a6",
  sequential: ["#cce3fd", "#9dc8f7", "#6aabf1", "#338ced", "#2370cd", "#1757ac", "#0e3d7e"],
  tooltipBg: "#ffffff",
  tooltipBorder: "rgba(11,18,32,0.12)",
};

export const DARK: ChartTheme = {
  mode: "dark",
  surface: "#0c1220",
  textPrimary: "#e8ecf4",
  textSecondary: "#8a93a8",
  grid: "#1c2435",
  axis: "#334058",
  emphasis: "#338ced",
  context: "#5b6478",
  sequential: ["#0e2a52", "#0f4a96", "#1b64be", "#257de0", "#519ced", "#84b9f3", "#b6d5f8"],
  tooltipBg: "#111a2b",
  tooltipBorder: "rgba(255,255,255,0.12)",
};

export const percent = (share: number, digits = 0) => `${(share * 100).toFixed(digits)}%`;
export const number = (n: number) => Math.round(n).toLocaleString("en-US");
