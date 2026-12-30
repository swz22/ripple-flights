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

/** Below this share, a reported delay is out of the ordinary for that hour. */
const USUALLY_SMOOTH = 0.25;

/**
 * Today against a normal day, for an airport the FAA reports delays at:
 * "Unusual for this hour: normally only 18% of PHX departures leave late on Tuesdays at
 * 11 AM local time." or, at an hour that is often slow, "Often a slow hour: …".
 */
export function normalSentence(code: string, n: NonNullable<ReturnType<typeof normalAt>>): string {
  const h = n.hour % 12 === 0 ? 12 : n.hour % 12;
  const ampm = n.hour < 12 ? "AM" : "PM";
  const pct = Math.round(n.share * 100);
  const when = `on ${WEEKDAYS[n.weekday]}s at ${h} ${ampm} local time`;
  return n.share < USUALLY_SMOOTH
    ? `Unusual for this hour: normally only ${pct}% of ${code} departures leave late ${when}.`
    : `Often a slow hour: ${pct}% of ${code} departures leave late ${when}, even normally.`;
}

/**
 * When a program ends, in the airport's own time zone with its abbreviation, plus
 * "tomorrow" when that is a later calendar day there: "1:59 AM PST tomorrow".
 */
export function endsAtLabel(endsAt: string, tz: string | undefined, now: Date): string {
  const end = new Date(endsAt);
  const time = new Intl.DateTimeFormat("en-US", {
    timeZone: tz,
    hour: "numeric",
    minute: "2-digit",
    timeZoneName: "short",
  }).format(end);
  const day = (d: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: tz }).format(d);
  return day(end) > day(now) ? `${time} tomorrow` : time;
}
