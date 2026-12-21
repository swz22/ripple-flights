import { delayColor } from "@/lib/replay/colors";

const css = (minutes: number) => {
  const [r, g, b] = delayColor(minutes);
  return `rgb(${r} ${g} ${b})`;
};

const GRADIENT = `linear-gradient(to right, ${[0, 15, 45, 90, 180].map(css).join(", ")})`;

export function Legend({ sourceAirport }: { sourceAirport: string }) {
  return (
    <div className="space-y-3 text-[11px] text-slate-400">
      <div>
        <div className="h-1.5 w-48 rounded-full" style={{ background: GRADIENT }} />
        <div className="mt-1 flex w-48 justify-between">
          <span>On time</span>
          <span>45</span>
          <span>90+ min late</span>
        </div>
      </div>
      <p className="flex items-center gap-2">
        <span
          className="h-0.5 w-6 rounded-full"
          style={{ background: `linear-gradient(to right, ${css(30)}, ${css(90)})` }}
        />
        Plane carrying {sourceAirport}'s delay
      </p>
      <p className="flex items-center gap-2">
        <span className="size-1.5 rounded-full" style={{ background: css(60) }} />
        <span className="-ml-0.5">Airport, by its last hour of departures</span>
      </p>
    </div>
  );
}
