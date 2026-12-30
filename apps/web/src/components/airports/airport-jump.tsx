"use client";

import { useRouter } from "next/navigation";

/** Switch to another airport's page without going back to the list. */
export function AirportJump({
  current,
  airports,
}: {
  current: string;
  airports: { code: string; city: string }[];
}) {
  const router = useRouter();
  return (
    <label className="flex items-center gap-2 text-sm text-muted">
      <span>Jump to</span>
      <select
        value={current}
        onChange={(e) => router.push(`/airports/${e.target.value}`)}
        className="h-9 rounded-lg border border-current/15 bg-transparent px-2 text-sm text-foreground"
      >
        {[...airports]
          .sort((a, b) => a.code.localeCompare(b.code))
          .map((a) => (
            <option key={a.code} value={a.code}>
              {a.code} · {a.city}
            </option>
          ))}
      </select>
    </label>
  );
}
