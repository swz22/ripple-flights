import { readFile } from "node:fs/promises";
import path from "node:path";
import { rippleArcs, US_OUTLINE } from "@/lib/replay/arcs";
import { MAP_HEIGHT, MAP_WIDTH } from "@/lib/replay/projection";
import type { ReplayDay, ReplayDayInfo } from "@/lib/replay/types";

export const OG_SIZE = { width: 1200, height: 630 };

export async function loadDay(date: string): Promise<ReplayDay> {
  const file = path.join(process.cwd(), "public", "replay", `${date}.json`);
  return JSON.parse(await readFile(file, "utf8")) as ReplayDay;
}

/** The day's delay arcs from the source airport, as an SVG data URL. */
export function arcsImage(day: ReplayDay): string {
  const { arcs, source } = rippleArcs(day);
  const paths = arcs
    .map(
      (a) =>
        `<path d="${a.d}" stroke="${a.color}" stroke-opacity="0.55" stroke-width="1.3" fill="none"/>`,
    )
    .join("");
  const ring = source
    ? `<circle cx="${source[0]}" cy="${source[1]}" r="9" fill="none" stroke="rgb(251,146,60)" stroke-width="2"/>`
    : "";
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${MAP_WIDTH} ${MAP_HEIGHT}"><path d="${US_OUTLINE}" fill="rgb(14,22,40)" stroke="rgb(74,96,140)" stroke-width="0.8"/>${paths}${ring}</svg>`;
  return `data:image/svg+xml;base64,${Buffer.from(svg).toString("base64")}`;
}

const number = (n: number) => n.toLocaleString("en-US");

/** Social preview card for a replay day. */
export function ReplayCard({
  info,
  day,
  eyebrow,
}: {
  info: ReplayDayInfo;
  day: ReplayDay;
  eyebrow: string;
}) {
  const s = info.summary;
  return (
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        background: "#060a14",
        color: "#e8ecf4",
        position: "relative",
      }}
    >
      {/* biome-ignore lint/performance/noImgElement: next/og renders plain <img> only */}
      <img
        src={arcsImage(day)}
        alt=""
        width={800}
        height={500}
        style={{ position: "absolute", right: -70, top: 80 }}
      />
      {/* Fade the map's left edge so the text always sits on a clean background. */}
      <div
        style={{
          position: "absolute",
          left: 0,
          top: 0,
          width: 640,
          height: "100%",
          background: "linear-gradient(to right, #060a14 62%, rgba(6,10,20,0))",
        }}
      />
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          padding: "60px 0 0 64px",
          width: 600,
          position: "relative",
        }}
      >
        <div style={{ fontSize: 20, letterSpacing: 6, color: "rgb(125,211,252)" }}>{eyebrow}</div>
        <div style={{ fontSize: 56, marginTop: 18, lineHeight: 1.1 }}>{info.place}</div>
        <div style={{ fontSize: 30, color: "#8a93a8", marginTop: 8 }}>
          {info.title.slice(info.place.length + 2)}
        </div>
        <div style={{ display: "flex", flexDirection: "column", marginTop: 40, gap: 20 }}>
          <Stat
            value={number(s.spread_min)}
            label={`minutes of delay passed on from ${info.airport}`}
          />
          <Stat value={number(s.spread_airports)} label="other airports reached" />
        </div>
      </div>
      <div style={{ position: "absolute", left: 64, bottom: 44, fontSize: 24, color: "#8a93a8" }}>
        Ripple · see how flight delays spread
      </div>
    </div>
  );
}

function Stat({ value, label }: { value: string; label: string }) {
  return (
    <div style={{ display: "flex", flexDirection: "column" }}>
      <div style={{ fontSize: 52, color: "#ffffff", whiteSpace: "nowrap" }}>{value}</div>
      <div style={{ fontSize: 22, color: "#8a93a8" }}>{label}</div>
    </div>
  );
}
