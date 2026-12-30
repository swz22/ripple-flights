import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ReplayView } from "@/components/replay/replay-view";
import { SiteHeader } from "@/components/site-header";
import { findReplayDay, REPLAY_DAYS } from "@/lib/replay/days";

export function generateStaticParams() {
  return REPLAY_DAYS.map(({ date }) => ({ date }));
}

export async function generateMetadata({ params }: PageProps<"/replay/[date]">): Promise<Metadata> {
  const { date } = await params;
  const day = findReplayDay(date);
  if (!day) return { title: "Ripple" };
  return { title: `${day.title} · Ripple`, description: day.kicker };
}

export default async function ReplayPage({ params }: PageProps<"/replay/[date]">) {
  const { date } = await params;
  const day = findReplayDay(date);
  if (!day) notFound();
  return (
    // Always dark, with the site menu on top so visitors can get back to the rest of the site.
    <div data-always-dark className="theme-dark flex flex-1 flex-col bg-[#060a14]">
      <SiteHeader width="edge" />
      <ReplayView info={day} days={REPLAY_DAYS} />
    </div>
  );
}
