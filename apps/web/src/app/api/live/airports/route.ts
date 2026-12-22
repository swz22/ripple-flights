import { cacheLife } from "next/cache";
import { connection } from "next/server";
import { type AirportEvent, FAA_EVENTS_URL, parseAirportEvents } from "@/lib/live/faa";

/** One shared fetch a minute for all visitors. Errors aren't cached, so the next request retries. */
async function getAirportEvents(): Promise<{ fetchedAt: string; events: AirportEvent[] }> {
  "use cache";
  cacheLife({ stale: 30, revalidate: 60, expire: 300 });
  const res = await fetch(FAA_EVENTS_URL, {
    headers: { "User-Agent": "ripple-flights (portfolio project)" },
    signal: AbortSignal.timeout(10_000),
  });
  if (!res.ok) throw new Error(`FAA responded ${res.status}`);
  return { fetchedAt: new Date().toISOString(), events: parseAirportEvents(await res.json()) };
}

export async function GET() {
  await connection(); // always run at request time, never at build time
  try {
    const data = await getAirportEvents();
    return Response.json(data, {
      headers: { "Cache-Control": "public, s-maxage=60, stale-while-revalidate=60" },
    });
  } catch (err) {
    console.error("live airports:", err);
    return Response.json({ error: "Airport status is unavailable right now." }, { status: 503 });
  }
}
