import { describe, expect, it } from "vitest";
import day from "../../../public/replay/2026-06-07.json";
import { heroSvg, outlineSvg } from "./hero-svg";
import type { ReplayDay } from "./types";

describe("heroSvg", () => {
  const svg = heroSvg(day as unknown as ReplayDay);

  it("is a standalone SVG with its own animation and a reduced-motion fallback", () => {
    expect(svg.startsWith("<svg xmlns=")).toBe(true);
    expect(svg).toContain("@keyframes");
    expect(svg).toContain("prefers-reduced-motion");
  });

  it("draws later departures later", () => {
    const delays = [...svg.matchAll(/animation-delay:([\d.]+)s/g)].map((m) => Number(m[1]));
    expect(delays.length).toBeGreaterThan(100);
    expect(delays.every((d, i) => i === 0 || d >= delays[i - 1])).toBe(true);
  });
});

describe("outlineSvg", () => {
  it("contains the US outline only", () => {
    expect(outlineSvg().match(/<path/g)).toHaveLength(1);
  });
});
