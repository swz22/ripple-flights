/**
 * Live airport status from the FAA's NAS Status service (public domain).
 *
 * Uses /api/airport-events, the JSON feed behind the FAA's own status dashboard. It
 * isn't formally documented, so parsing is defensive: unknown or missing fields are
 * skipped rather than trusted, and a malformed entry never breaks the rest.
 *
 * Airport closures, de-icing and runway configuration are left out on purpose: most
 * "closures" in the feed are notices such as night curfews or limits on private
 * planes, not disruptions to airline flights.
 */

export const FAA_EVENTS_URL = "https://nasstatus.faa.gov/api/airport-events";

export type AirportEventKind = "ground_stop" | "ground_delay" | "departure_delay" | "arrival_delay";

/** Most severe first. */
export const EVENT_KINDS: AirportEventKind[] = [
  "ground_stop",
  "ground_delay",
  "departure_delay",
  "arrival_delay",
];

export const EVENT_LABELS: Record<AirportEventKind, string> = {
  ground_stop: "Ground stop",
  ground_delay: "Ground delay program",
  departure_delay: "Departure delays",
  arrival_delay: "Arrival delays",
};

const SOURCE_KEYS: Record<AirportEventKind, string> = {
  ground_stop: "groundStop",
  ground_delay: "groundDelay",
  departure_delay: "departureDelay",
  arrival_delay: "arrivalDelay",
};

export interface AirportEvent {
  code: string;
  name: string | null;
  lat: number;
  lon: number;
  kind: AirportEventKind;
  reason: string | null;
  avgDelayMin: number | null;
  maxDelayMin: number | null;
  endsAt: string | null;
}

const num = (v: unknown): number | null =>
  typeof v === "number" && Number.isFinite(v)
    ? v
    : typeof v === "string" && v.trim() !== "" && Number.isFinite(Number(v))
      ? Number(v)
      : null;
const str = (v: unknown): string | null => (typeof v === "string" && v.trim() ? v.trim() : null);
const isoOrNull = (v: unknown): string | null => {
  const s = str(v);
  return s && !Number.isNaN(Date.parse(s)) ? new Date(s).toISOString() : null;
};

/** Turn the FAA's response into one entry per airport per kind of disruption. */
export function parseAirportEvents(payload: unknown): AirportEvent[] {
  if (!Array.isArray(payload)) throw new Error("FAA airport events: expected a list");
  const events: AirportEvent[] = [];
  for (const entry of payload) {
    if (!entry || typeof entry !== "object") continue;
    const e = entry as Record<string, unknown>;
    const code = str(e.airportId);
    const lat = num(e.latitude);
    const lon = num(e.longitude);
    if (!code || lat === null || lon === null) continue;
    for (const kind of EVENT_KINDS) {
      const raw = e[SOURCE_KEYS[kind]];
      if (!raw || typeof raw !== "object") continue;
      const d = raw as Record<string, unknown>;
      events.push({
        code,
        name: str(e.airportLongName),
        lat,
        lon,
        kind,
        reason: str(d.impactingCondition) ?? str(d.reason),
        avgDelayMin: num(d.avgDelay) ?? num(d.averageDelay),
        maxDelayMin: num(d.maxDelay) ?? num(d.maximumDelay),
        endsAt: isoOrNull(d.endTime),
      });
    }
  }
  return events.sort(
    (a, b) =>
      EVENT_KINDS.indexOf(a.kind) - EVENT_KINDS.indexOf(b.kind) || a.code.localeCompare(b.code),
  );
}
