import { AIRPORT_PLACES } from "@/lib/analytics/data";
import { project } from "@/lib/replay/projection";

// Mixed from the card's text colour (darker blue in light mode, lighter in dark), with a
// floor high enough that the quietest cells still show on a dark card.
const shade = (value: number, max: number) =>
  `color-mix(in srgb, currentColor ${Math.round(25 + 75 * Math.min(1, value / max))}%, transparent)`;

/** Every day as a tiny square, darker when more flights ran late. */
export function MiniCalendar({ days }: { days: { date: string; late_share: number }[] }) {
  const max = Math.max(...days.map((d) => d.late_share));
  // Pad the first week so rows line up with weekdays (Monday first).
  const offset = (new Date(`${days[0].date}T12:00:00Z`).getUTCDay() + 6) % 7;
  return (
    <div aria-hidden="true" className="grid grid-flow-col grid-rows-7 gap-[2px]">
      {Array.from({ length: offset }, (_, i) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: fixed padding cells
        <span key={`pad-${i}`} className="size-[5px]" />
      ))}
      {days.map((d) => (
        <span
          key={d.date}
          className="size-[5px] rounded-[1px]"
          style={{ background: shade(d.late_share, max) }}
        />
      ))}
    </div>
  );
}

/** One airport's weekday × hour grid. */
export function MiniHeatmap({
  cells,
}: {
  cells: { weekday: number; hour: number; late_share: number }[];
}) {
  const hours = [...new Set(cells.map((c) => c.hour))].sort((a, b) => a - b);
  const max = Math.max(...cells.map((c) => c.late_share));
  const at = new Map(cells.map((c) => [`${c.weekday}-${c.hour}`, c.late_share]));
  return (
    <div
      aria-hidden="true"
      className="grid gap-[2px]"
      style={{ gridTemplateColumns: `repeat(${hours.length}, minmax(0, 1fr))` }}
    >
      {Array.from({ length: 7 }, (_, d) =>
        hours.map((h) => {
          const v = at.get(`${d}-${h}`);
          return (
            <span
              key={`${d}-${h}`}
              className="h-[7px] rounded-[1px]"
              style={{ background: v === undefined ? "transparent" : shade(v, max) }}
            />
          );
        }),
      )}
    </div>
  );
}

/** A small US map (a shared, cached outline image) with dots at the given airports. */
export function MiniMap({ codes, highlight }: { codes: string[]; highlight?: string[] }) {
  const dots = codes.flatMap((code) => {
    const place = AIRPORT_PLACES[code];
    const p = place && project(place[2], place[1]);
    return p ? [{ code, p }] : [];
  });
  return (
    <div className="relative" aria-hidden="true">
      {/* biome-ignore lint/performance/noImgElement: a tiny shared SVG */}
      <img src="/us-outline.svg" alt="" width={975} height={610} className="h-auto w-full" />
      <svg viewBox="0 0 975 610" aria-hidden="true" className="absolute inset-0 h-full w-full">
        {dots.map(({ code, p }) => (
          <circle
            key={code}
            cx={p[0]}
            cy={p[1]}
            r={highlight?.includes(code) ? 16 : 9}
            fill={highlight?.includes(code) ? "#f18a59" : "currentColor"}
            fillOpacity={highlight?.includes(code) ? 0.9 : 0.55}
          />
        ))}
      </svg>
    </div>
  );
}
