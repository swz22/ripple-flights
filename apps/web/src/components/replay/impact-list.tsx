import { delayColor } from "@/lib/replay/colors";

interface ImpactListProps {
  sourceAirport: string;
  airports: { code: string; city: string; minutes: number }[];
}

/** Live ranking of the airports that received the most delay from the source. */
export function ImpactList({ sourceAirport, airports }: ImpactListProps) {
  const max = airports[0]?.minutes ?? 1;
  return (
    <div className="w-full lg:w-56">
      <h2 className="text-[11px] font-medium uppercase tracking-[0.18em] text-sky-300/80">
        Hit hardest by {sourceAirport}
      </h2>
      {airports.length === 0 ? (
        <p className="mt-2 text-xs text-slate-500">No delay passed on yet.</p>
      ) : (
        <ol className="mt-2 space-y-1.5">
          {airports.map((a) => {
            const [r, g, b] = delayColor(Math.min(180, 30 + a.minutes / 8));
            return (
              <li key={a.code} className="text-xs">
                <div className="flex justify-between gap-2">
                  <span className="truncate text-slate-200">
                    <span className="font-medium">{a.code}</span>{" "}
                    <span className="text-slate-500">{a.city}</span>
                  </span>
                  <span className="shrink-0 font-mono tabular-nums text-slate-300">
                    {a.minutes.toLocaleString("en-US")} min
                  </span>
                </div>
                <div className="mt-1 h-1 rounded-full bg-white/5">
                  <div
                    className="h-1 rounded-full transition-[width] duration-300"
                    style={{
                      width: `${(a.minutes / max) * 100}%`,
                      background: `rgb(${r} ${g} ${b})`,
                    }}
                  />
                </div>
              </li>
            );
          })}
        </ol>
      )}
    </div>
  );
}
