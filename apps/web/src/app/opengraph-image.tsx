import { ImageResponse } from "next/og";
import { loadDay, OG_SIZE, ReplayCard } from "@/lib/og/replay-card";
import { REPLAY_DAYS } from "@/lib/replay/days";

export const size = OG_SIZE;
export const contentType = "image/png";
export const alt = "Ripple: a map of flight delays spreading across the US";

/** Site-wide preview: the featured replay day. */
export default async function Image() {
  const info = REPLAY_DAYS[0];
  const day = await loadDay(info.date);
  return new ImageResponse(<ReplayCard info={info} day={day} eyebrow="RIPPLE" />, {
    ...size,
    // Past days never change, so the CDN can keep each image for a year.
    headers: { "Cache-Control": "public, max-age=31536000, immutable" },
  });
}
