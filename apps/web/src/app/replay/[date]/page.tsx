import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ReplayView } from "@/components/replay/replay-view";
import { REPLAY_DAYS } from "@/lib/replay/types";

export function generateStaticParams() {
  return REPLAY_DAYS.map(({ date }) => ({ date }));
}

export async function generateMetadata({ params }: PageProps<"/replay/[date]">): Promise<Metadata> {
  const { date } = await params;
  const day = REPLAY_DAYS.find((d) => d.date === date);
  return { title: day ? `${day.title} · Ripple` : "Ripple" };
}

export default async function ReplayPage({ params }: PageProps<"/replay/[date]">) {
  const { date } = await params;
  const day = REPLAY_DAYS.find((d) => d.date === date);
  if (!day) notFound();
  return <ReplayView date={day.date} title={day.title} />;
}
