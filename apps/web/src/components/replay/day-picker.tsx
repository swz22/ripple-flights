"use client";

import Link from "next/link";
import { useEffect, useRef } from "react";
import type { ReplayDayInfo } from "@/lib/replay/types";

interface DayPickerProps {
  current: string;
  days: ReplayDayInfo[];
}

/** Menu of the other replay days. Uses <details> so it works without JavaScript. */
export function DayPicker({ current, days }: DayPickerProps) {
  const menu = useRef<HTMLDetailsElement>(null);
  const close = (refocus: boolean) => {
    const el = menu.current;
    if (!el?.open) return;
    el.open = false;
    if (refocus) el.querySelector("summary")?.focus();
  };

  // Close on Esc (before it reaches the chain panel underneath) and on clicks outside.
  // biome-ignore lint/correctness/useExhaustiveDependencies: close only reads the ref
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && menu.current?.open) {
        e.stopPropagation();
        close(true);
      }
    };
    const onPointer = (e: PointerEvent) => {
      if (menu.current && !menu.current.contains(e.target as Node)) close(false);
    };
    document.addEventListener("keydown", onKey, true);
    document.addEventListener("pointerdown", onPointer);
    return () => {
      document.removeEventListener("keydown", onKey, true);
      document.removeEventListener("pointerdown", onPointer);
    };
  }, []);

  return (
    <details ref={menu} className="group pointer-events-auto relative inline-block">
      <summary className="flex cursor-pointer list-none items-center gap-1.5 rounded-full border border-white/10 px-3 py-1 text-xs text-slate-300 transition hover:border-white/25 hover:text-slate-100 [&::-webkit-details-marker]:hidden">
        {days.length} replay days
        <svg
          viewBox="0 0 20 20"
          className="size-3.5 transition group-open:rotate-180"
          fill="currentColor"
          aria-hidden="true"
        >
          <path d="M5.2 7.7a.75.75 0 0 1 1.06.02L10 11.6l3.74-3.88a.75.75 0 1 1 1.08 1.04l-4.28 4.44a.75.75 0 0 1-1.08 0L5.18 8.76a.75.75 0 0 1 .02-1.06Z" />
        </svg>
      </summary>
      {/* Phones: span the screen with a margin (fixed, but still opening just below the
          button), since the button sits too far right for a 20rem menu to fit. */}
      <ul className="absolute left-0 z-20 mt-2 w-80 space-y-1 rounded-2xl border border-white/10 bg-slate-950/95 p-2 shadow-2xl backdrop-blur-md max-sm:fixed max-sm:inset-x-4 max-sm:w-auto">
        {days.map((day) => {
          const active = day.date === current;
          return (
            <li key={day.date}>
              <Link
                href={`/replay/${day.date}`}
                onClick={() => close(false)}
                aria-current={active ? "page" : undefined}
                className={`block rounded-xl px-3 py-2 transition ${
                  active ? "bg-white/10" : "hover:bg-white/5"
                }`}
              >
                <span className="block text-sm font-medium text-slate-100">{day.title}</span>
                <span className="mt-0.5 block text-xs leading-snug text-slate-400">
                  {day.kicker}
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </details>
  );
}
