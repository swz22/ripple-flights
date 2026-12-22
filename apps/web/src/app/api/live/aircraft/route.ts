import { cacheLife } from "next/cache";
import { connection } from "next/server";
import { fetchAllAircraft, isAirline, toColumns } from "@/lib/live/aircraft";

// A full round of spaced requests takes about 25 seconds.
export const maxDuration = 60;

/**
 * One shared round of requests at most every 90 seconds, for every visitor. Between
 * refreshes visitors get the cached copy; failures aren't cached.
 */
async function getAircraft() {
  "use cache";
  cacheLife({ stale: 60, revalidate: 90, expire: 3600 });
  const { aircraft, areasFailed } = await fetchAllAircraft();
  const fetchedAt = Date.now();
  // Airliners only: the story is airline delay, and it keeps the payload small.
  const airliners = aircraft.filter((a) => isAirline(a.callsign));
  return {
    fetchedAt,
    areasFailed,
    count: airliners.length,
    aircraft: toColumns(airliners, fetchedAt),
  };
}

export async function GET() {
  await connection(); // always run at request time, never at build time
  try {
    const data = await getAircraft();
    return Response.json(data, {
      headers: { "Cache-Control": "public, s-maxage=90, stale-while-revalidate=90" },
    });
  } catch (err) {
    console.error("live aircraft:", err);
    return Response.json({ error: "Live aircraft are paused right now." }, { status: 503 });
  }
}
