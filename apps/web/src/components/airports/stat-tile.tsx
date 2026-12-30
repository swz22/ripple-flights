interface StatTileProps {
  label: string;
  value: string;
  /** Plain-English comparison, e.g. "6 points above the US average". */
  comparison?: string;
}

export function StatTile({ label, value, comparison }: StatTileProps) {
  return (
    <div className="rounded-2xl border border-current/10 bg-white p-5 dark:bg-[#0c1220]">
      <p className="text-sm text-muted">{label}</p>
      <p className="mt-1 text-3xl font-semibold tracking-tight">{value}</p>
      {comparison && <p className="mt-1 text-xs text-muted">{comparison}</p>}
    </div>
  );
}

/** "8 min longer than the US average (73 min)" / "About the same as the US average (73 min)". */
export function compareMinutes(value: number, baseline: number): string {
  const diff = Math.round(value) - Math.round(baseline);
  const us = `the US average (${Math.round(baseline)} min)`;
  if (Math.abs(diff) <= 1) return `About the same as ${us}`;
  return `${Math.abs(diff)} min ${diff > 0 ? "longer" : "shorter"} than ${us}`;
}

/** "6 points above the US average" / "about the same as the US average". */
export function comparePoints(value: number, baseline: number, unit = "points"): string {
  const diff = (value - baseline) * 100;
  if (Math.abs(diff) < 0.5)
    return `About the same as the US average (${(baseline * 100).toFixed(1)}%)`;
  const n = Math.abs(diff) < 1 ? Math.abs(diff).toFixed(1) : Math.round(Math.abs(diff)).toString();
  return `${n} ${unit} ${diff > 0 ? "above" : "below"} the US average (${(baseline * 100).toFixed(1)}%)`;
}
