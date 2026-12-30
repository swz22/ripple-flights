/**
 * The N154AA example as a picture: for each flight, how late it left, split into delay
 * carried in from the plane's previous flight and new delay added there, with the minutes
 * soaked up on the ground shown beside it. One minute scale for every row.
 */

export interface DiagramLeg {
  route: string;
  /** Minutes passed on from the previous flight. */
  carried: number;
  /** New delay added at this airport. */
  added: number;
  /** Minutes the turnaround soaked up before this flight. */
  absorbed: number;
}

// Validated categorical slots (light / dark), checked for colour-blind separation and
// contrast: carried delay in the orange of the replay's delay trails, new delay in the
// site's blue, absorbed as a gray outline.
const CARRIED = "bg-[#f47230] dark:bg-[#e76624]";
const ADDED = "bg-[#257de0] dark:bg-[#338ced]";

export function ChainDiagram({ legs }: { legs: DiagramLeg[] }) {
  const max = Math.max(...legs.map((l) => l.carried + l.added + l.absorbed));
  const width = (minutes: number) => `${(minutes / max) * 100}%`;
  return (
    <figure className="rounded-xl border border-current/10 p-4">
      <figcaption className="text-sm font-medium">How one plane passed delay along</figcaption>
      <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted">
        <li className="flex items-center gap-1.5">
          <span aria-hidden="true" className={`size-2 rounded-full ${CARRIED}`} />
          Carried in from the previous flight
        </li>
        <li className="flex items-center gap-1.5">
          <span aria-hidden="true" className={`size-2 rounded-full ${ADDED}`} />
          New delay added here
        </li>
        <li className="flex items-center gap-1.5">
          <span aria-hidden="true" className="size-2 rounded-full border border-current/40" />
          Soaked up on the ground
        </li>
      </ul>
      <ol className="mt-4 space-y-3">
        {legs.map((leg) => {
          const left = leg.carried + leg.added;
          return (
            <li key={leg.route}>
              <div className="flex items-baseline justify-between gap-3 text-sm">
                <span className="font-medium">{leg.route}</span>
                <span className="tabular-nums text-muted">left {left} min late</span>
              </div>
              <div
                role="img"
                aria-label={`${leg.route}: ${leg.carried} minutes carried in, ${leg.added} added, ${leg.absorbed} soaked up on the ground`}
                className="mt-1.5 flex h-2 gap-0.5"
              >
                {leg.carried > 0 && (
                  <span
                    className={`rounded-l-full ${CARRIED}`}
                    style={{ width: width(leg.carried) }}
                  />
                )}
                {leg.added > 0 && (
                  <span
                    className={`${ADDED} ${leg.carried > 0 ? "" : "rounded-l-full"}`}
                    style={{ width: width(leg.added) }}
                  />
                )}
                {leg.absorbed > 0 && (
                  <span
                    className="rounded-r-full border border-dashed border-current/40"
                    style={{ width: width(leg.absorbed) }}
                  />
                )}
              </div>
            </li>
          );
        })}
      </ol>
    </figure>
  );
}
