import { delayColor } from "@/lib/replay/colors";

interface ImpactListProps {
  sourceAirport: string;
  airports: { index: number; code: string; city: string; minutes: number }[];
  /** Opens the biggest chain through an airport; rows become buttons when given. */
  onOpen?: (airport: number) => void;
}

/** Live ranking of the airports that received the most delay from the source. */
export function ImpactList({ sourceAirport, airports, onOpen }: ImpactListProps) {
  const max = airports[0]?.minutes ?? 1;
  return (
    <div className="w-full lg:w-56">
      <h2 className="text-[11px] font-medium uppercase tracking-[0.18em] text-sky-300/80">
        Hit hardest by {sourceAirport}
      </h2>
      {airports.length === 0 ? (
        <p className="mt-2 text-xs text-slate-500">No delay passed on yet.</p>
      ) : (
        <ol className="mt-2 space-y-0.5">
          {airports.map((a) => {
            const [r, g, b] = delayColor(Math.min(180, 30 + a.minutes / 8));
            const row = (
              <>
                <span className="flex justify-between gap-2">
                  <span className="truncate text-slate-200">
                    <span className="font-medium">{a.code}</span>{" "}
                    <span className="text-slate-500">{a.city}</span>
                  </span>
                  <span className="shrink-0 font-mono tabular-nums text-slate-300">
                    {a.minutes.toLocaleString("en-US")} min
                  </span>
                </span>
                <span className="mt-1 block h-1 rounded-full bg-white/5">
                  <span
                    className="block h-1 rounded-full transition-[width] duration-300"
                    style={{
                      width: `${(a.minutes / max) * 100}%`,
                      background: `rgb(${r} ${g} ${b})`,
                    }}
                  />
                </span>
              </>
            );
            return (
              <li key={a.code} className="text-xs">
                {onOpen ? (
                  <button
                    type="button"
                    data-open-chain={a.code}
                    onClick={() => onOpen(a.index)}
                    aria-label={`${a.code} ${a.city}, ${a.minutes} minutes. Open the biggest delay chain through ${a.code}`}
                    className="pointer-events-auto -mx-1.5 block w-[calc(100%+0.75rem)] rounded-md px-1.5 py-1 text-left transition hover:bg-white/5 focus-visible:outline-2 focus-visible:outline-sky-400"
                  >
                    {row}
                  </button>
                ) : (
                  <div className="py-1">{row}</div>
                )}
              </li>
            );
          })}
        </ol>
      )}
    </div>
  );
}
