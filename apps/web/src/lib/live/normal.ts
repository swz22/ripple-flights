/**
 * "What's normal right now" for an airport: the share of its departures that left late
 * in 2026 on the same weekday and hour, in the airport's own time zone.
 */

const WEEKDAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

export interface AirportNormal {
  tz: string;
  /** Share of departures leaving late across the whole period. */
  overall: number;
  /** 7 × 24 shares (Monday 00:00 first), or null where there were too few flights. */
  cells: (number | null)[];
}

export type NormalTable = Record<string, AirportNormal>;

/** Weekday (Monday = 0) and hour at `date` in the given time zone. */
export function localWeekdayHour(date: Date, tz: string): { weekday: number; hour: number } {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: tz,
    weekday: "short",
    hour: "numeric",
    hourCycle: "h23",
  }).formatToParts(date);
  const weekdayName = parts.find((p) => p.type === "weekday")?.value ?? "Mon";
  const hour = Number(parts.find((p) => p.type === "hour")?.value ?? 0);
  const weekday = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].indexOf(weekdayName);
  return { weekday: Math.max(0, weekday), hour };
}

export function normalAt(table: NormalTable, code: string, date: Date) {
  const airport = table[code];
  if (!airport) return null;
  const { weekday, hour } = localWeekdayHour(date, airport.tz);
  const share = airport.cells[weekday * 24 + hour];
  if (share === null || share === undefined) return null;
  return { weekday, hour, share, overall: airport.overall };
}

/** "Usually 18% of PHX departures leave late on Tuesdays at 11 AM local time." */
export function normalSentence(code: string, n: NonNullable<ReturnType<typeof normalAt>>): string {
  const h = n.hour % 12 === 0 ? 12 : n.hour % 12;
  const ampm = n.hour < 12 ? "AM" : "PM";
  const pct = Math.round(n.share * 100);
  return `Usually ${pct}% of ${code} departures leave late on ${WEEKDAYS[n.weekday]}s at ${h} ${ampm} local time.`;
}
