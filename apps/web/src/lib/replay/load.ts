import type { ReplayDay } from "./types";

export async function loadReplayDay(date: string, signal?: AbortSignal): Promise<ReplayDay> {
  const res = await fetch(`/replay/${date}.json`, { signal });
  if (!res.ok) throw new Error(`Could not load replay data for ${date} (${res.status})`);
  return (await res.json()) as ReplayDay;
}
