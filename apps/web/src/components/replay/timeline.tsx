"use client";

import type React from "react";
import { formatClock } from "@/lib/replay/model";

const SPEEDS = [1, 2, 4];

interface TimelineProps {
  start: number;
  end: number;
  time: number;
  playing: boolean;
  speed: number;
  timeZoneLabel: string;
  /** True while the quiet hours are being fast-forwarded. */
  cruising?: boolean;
  onToggle: () => void;
  onSeek: (time: number) => void;
  onSpeed: (speed: number) => void;
}

export function Timeline({
  start,
  end,
  time,
  playing,
  speed,
  timeZoneLabel,
  cruising = false,
  onToggle,
  onSeek,
  onSpeed,
}: TimelineProps) {
  const hours = [];
  for (let h = Math.ceil(start / 180) * 180; h <= end; h += 180) hours.push(h);

  return (
    <div className="flex items-center gap-4">
      <button
        type="button"
        onClick={onToggle}
        aria-label={playing ? "Pause" : "Play"}
        className="grid size-11 shrink-0 place-items-center rounded-full bg-sky-300 text-slate-950 shadow-[0_0_24px_rgba(125,211,252,0.35)] transition hover:bg-sky-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-200"
      >
        {playing ? (
          <svg viewBox="0 0 24 24" className="size-5" fill="currentColor" aria-hidden="true">
            <rect x="6" y="5" width="4" height="14" rx="1" />
            <rect x="14" y="5" width="4" height="14" rx="1" />
          </svg>
        ) : (
          <svg viewBox="0 0 24 24" className="ml-0.5 size-5" fill="currentColor" aria-hidden="true">
            <path d="M8 5.5v13a1 1 0 0 0 1.5.86l10.5-6.5a1 1 0 0 0 0-1.72L9.5 4.64A1 1 0 0 0 8 5.5Z" />
          </svg>
        )}
      </button>

      <div className="min-w-0 flex-1">
        <div className="flex items-baseline justify-between gap-3">
          <p className="font-mono text-xl tabular-nums tracking-tight text-slate-50 sm:text-2xl">
            {formatClock(time)}
            <span className="ml-2 font-sans text-xs text-slate-400">{timeZoneLabel}</span>
            {cruising && (
              <span className="ml-3 rounded-full bg-sky-300/10 px-2 py-0.5 align-middle font-sans text-[11px] text-sky-200">
                Fast-forwarding the quiet hours
              </span>
            )}
          </p>
          <fieldset className="flex gap-1">
            <legend className="sr-only">Playback speed</legend>
            {SPEEDS.map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => onSpeed(s)}
                aria-pressed={speed === s}
                // The invisible ::after stretches the tap area to 44px tall without moving
                // anything; it stops 2px short sideways so neighbours never overlap.
                className={`relative rounded-md px-2 py-0.5 text-xs tabular-nums transition after:absolute after:-inset-x-0.5 after:-inset-y-3 after:content-[''] ${
                  speed === s
                    ? "bg-slate-100/15 text-slate-50"
                    : "text-slate-400 hover:text-slate-200"
                }`}
              >
                {s}×
              </button>
            ))}
          </fieldset>
        </div>
        <input
          type="range"
          min={start}
          max={end}
          step={1}
          value={time}
          onChange={(e) => onSeek(Number(e.target.value))}
          // Arrow keys move 15 minutes (an hour with Shift) instead of the browser's one
          // minute of a 1,440-minute day.
          onKeyDown={(e) => {
            const dir = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 }[e.key];
            if (!dir) return;
            e.preventDefault();
            onSeek(time + dir * (e.shiftKey ? 60 : 15));
          }}
          aria-label="Time of day"
          aria-keyshortcuts="Space ArrowLeft ArrowRight"
          aria-valuetext={formatClock(time)}
          className="timeline-range mt-1 w-full"
          style={
            { "--progress": `${((time - start) / (end - start)) * 100}%` } as React.CSSProperties
          }
        />
        <div className="relative mt-1 h-4 text-[11px] text-slate-400" aria-hidden="true">
          {hours.map((h) => (
            <span
              key={h}
              // Every 3 hours on wider screens, every 6 on phones.
              className={`absolute -translate-x-1/2 whitespace-nowrap ${h % 360 ? "hidden sm:block" : ""}`}
              style={{ left: `${((h - start) / (end - start)) * 100}%` }}
            >
              {formatClock(h).replace(":00", "").replace(" +1", "")}
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}
