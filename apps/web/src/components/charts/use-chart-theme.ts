"use client";

import { useEffect, useState } from "react";
import { type ChartTheme, DARK, LIGHT } from "./theme";

/** Follows the visitor's light/dark setting, including changes while the page is open. */
export function useChartTheme(): ChartTheme {
  const [theme, setTheme] = useState<ChartTheme>(LIGHT);
  useEffect(() => {
    const query = window.matchMedia("(prefers-color-scheme: dark)");
    const update = () => setTheme(query.matches ? DARK : LIGHT);
    update();
    query.addEventListener("change", update);
    return () => query.removeEventListener("change", update);
  }, []);
  return theme;
}
