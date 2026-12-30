import { type CauseShare, causeShares } from "@/lib/replay/days";
import type { ReplayDayInfo } from "@/lib/replay/types";

/**
 * Categorical colours, checked for colour-blind separation and contrast on the page's
 * dark background. Late planes take the orange of the map's delay trails, since they
 * are the same thing: delay carried in by an earlier flight.
 */
const COLOR: Record<CauseShare["key"], string> = {
  late_aircraft: "#e76624",
  airline: "#00a888",
  weather_traffic: "#338ced",
};

/** Why the source airport was late, as one bar split three ways, with a labelled key. */
export function CauseBar({ day }: { day: ReplayDayInfo }) {
  const shares = causeShares(day);
  const summary = shares.map((s) => `${s.label} ${s.percent}%`).join(", ");
  return (
    <figure className="pointer-events-auto">
      <figcaption className="text-[11px] font-medium uppercase tracking-[0.18em] text-sky-300/80">
        Why {day.airport} was late
      </figcaption>
      <div
        role="img"
        aria-label={`Delay minutes at ${day.airport} by cause: ${summary}`}
        className="mt-3 flex h-2 gap-0.5 overflow-hidden rounded-full"
      >
        {shares.map(
          (s) =>
            s.percent > 0 && (
              <div
                key={s.key}
                title={`${s.label}: ${s.percent}%`}
                className="h-full"
                style={{ flexGrow: s.share, background: COLOR[s.key] }}
              />
            ),
        )}
      </div>
      <ul className="mt-3 space-y-1.5 text-xs">
        {shares.map((s) => (
          <li key={s.key} className="flex items-center gap-2">
            <span
              aria-hidden
              className="size-2 shrink-0 rounded-full"
              style={{ background: COLOR[s.key] }}
            />
            <span className="text-slate-300">{s.label}</span>
            <span className="ml-auto font-mono tabular-nums text-slate-100">{s.percent}%</span>
          </li>
        ))}
      </ul>
      <p className="mt-2 text-[11px] leading-snug text-slate-400 [@media(max-height:779px)]:hidden">
        Share of delay minutes, as airlines reported them.
      </p>
    </figure>
  );
}
