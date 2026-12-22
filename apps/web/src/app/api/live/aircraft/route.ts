import { after, connection } from "next/server";
import { fetchArea, isAirline, toColumns } from "@/lib/live/aircraft";
import { COVERAGE } from "@/lib/live/coverage";
import { AircraftRounds, type RoundEvent } from "@/lib/live/rounds";

// A full round of spaced requests takes about 25 seconds.
export const maxDuration = 60;

// Shared by every request this server handles, so visitors share rounds.
const rounds = new AircraftRounds({
  areas: COVERAGE.length,
  // Airliners only: the story is airline delay, and it keeps responses small.
  fetchArea: async (area) => (await fetchArea(COVERAGE[area])).filter((a) => isAirline(a.callsign)),
});

/**
 * Streams newline-separated JSON: one line per coverage area as soon as it's
 * available, then a final {"type":"done"} line (with "error" if the feed is paused).
 */
export async function GET() {
  await connection(); // always run at request time, never at build time
  const encoder = new TextEncoder();
  let controller!: ReadableStreamDefaultController<Uint8Array>;
  let open = true;
  const stream = new ReadableStream<Uint8Array>({
    start(c) {
      controller = c;
    },
    cancel() {
      open = false; // the visitor left; the round carries on for everyone else
    },
  });

  const send = (event: RoundEvent) => {
    if (!open) return;
    const line =
      event.type === "area"
        ? {
            type: "area",
            area: event.result.area,
            fetchedAt: event.result.fetchedAt,
            aircraft: toColumns(event.result.aircraft, event.result.fetchedAt),
          }
        : event;
    controller.enqueue(encoder.encode(`${JSON.stringify(line)}\n`));
    if (event.type === "done") {
      open = false;
      controller.close();
    }
  };

  const round = rounds.subscribe(send);
  // Keep the server running until the round finishes, even if this visitor leaves.
  if (round) after(round);

  return new Response(stream, {
    headers: { "Content-Type": "application/x-ndjson", "Cache-Control": "no-store" },
  });
}
