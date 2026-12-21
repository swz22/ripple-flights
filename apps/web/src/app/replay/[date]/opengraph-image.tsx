import { notFound } from "next/navigation";
import { ImageResponse } from "next/og";
import { loadDay, OG_SIZE, ReplayCard } from "@/lib/og/replay-card";
import { findReplayDay, REPLAY_DAYS } from "@/lib/replay/days";

export const size = OG_SIZE;
export const contentType = "image/png";
export const alt = "Map of flight delays spreading from one airport across the US";

export function generateStaticParams() {
  return REPLAY_DAYS.map(({ date }) => ({ date }));
}

export default async function Image({ params }: { params: Promise<{ date: string }> }) {
  const { date } = await params;
  const info = findReplayDay(date);
  if (!info) notFound();
  const day = await loadDay(date);
  return new ImageResponse(<ReplayCard info={info} day={day} eyebrow="DELAY REPLAY" />, {
    ...size,
    // Past days never change, so the CDN can keep each image for a year.
    headers: { "Cache-Control": "public, max-age=31536000, immutable" },
  });
}
