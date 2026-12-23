import { REPLAY_DAYS } from "@/lib/replay/days";
import { heroSvg } from "@/lib/replay/hero-svg";
import type { ReplayDay } from "@/lib/replay/types";

/** The home page's animated map, built once when the site builds and served as a file. */
export async function GET() {
  const { date } = REPLAY_DAYS[0];
  const day = (await import(`../../../public/replay/${date}.json`)).default as ReplayDay;
  return new Response(heroSvg(day), {
    headers: { "Content-Type": "image/svg+xml", "Cache-Control": "public, max-age=3600" },
  });
}
