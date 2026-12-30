import Link from "next/link";
import type React from "react";
import { delayColor } from "@/lib/replay/colors";

const css = (minutes: number, alpha = 255) => {
  const [r, g, b] = delayColor(minutes);
  return `rgb(${r} ${g} ${b} / ${alpha / 255})`;
};

// The scale runs 0 to 90+ minutes, with each colour stop placed at its minute value, so the
// "45" label sits exactly where the colour means 45 minutes.
const SCALE_MAX = 90;
const GRADIENT = `linear-gradient(to right, ${[0, 15, 45, 90]
  .map((m) => `${css(m)} ${(m / SCALE_MAX) * 100}%`)
  .join(", ")})`;

/** One key row: a fixed-width swatch slot, so every label starts at the same place. */
function Row({ swatch, children }: { swatch: React.ReactNode; children: React.ReactNode }) {
  return (
    <p className="flex items-center gap-2">
      <span aria-hidden="true" className="flex w-6 shrink-0 justify-center">
        {swatch}
      </span>
      <span>{children}</span>
    </p>
  );
}

/** The map key. `compact` (phones, tablets) keeps the colour scale, trails and airports. */
export function Legend({
  sourceAirport,
  compact = false,
}: {
  sourceAirport: string;
  compact?: boolean;
}) {
  return (
    <div className="space-y-2.5 text-[11px] text-slate-400">
      <div>
        <div className="h-1.5 w-48 rounded-full" style={{ background: GRADIENT }} />
        <div className="relative mt-1 h-4 w-48">
          <span className="absolute left-0">On time</span>
          <span className="absolute left-1/2 -translate-x-1/2">45</span>
          <span className="absolute right-0">90+ min late</span>
        </div>
      </div>
      <Row
        swatch={
          <span
            className="h-0.5 w-6 rounded-full"
            style={{ background: `linear-gradient(to right, ${css(30)}, ${css(90)})` }}
          />
        }
      >
        Trail of a plane carrying {sourceAirport}'s delay
      </Row>
      <Row swatch={<span className="size-1.5 rounded-full" style={{ background: css(60) }} />}>
        Airport: how late departures were in the last hour
      </Row>
      {!compact && (
        // Short screens (under 760px tall) keep just the essentials.
        <div className="space-y-2.5 [@media(max-height:759px)]:hidden">
          <Row swatch={<span className="size-1.5 rounded-full bg-[rgb(120_140_175/0.75)]" />}>
            Airport with no departures that hour
          </Row>
          <Row
            swatch={<span className="size-4 rounded-full" style={{ background: css(60, 70) }} />}
          >
            Glow: late departures (bigger is later)
          </Row>
          <p className="pl-8">
            <Link
              href="/about#chains"
              className="pointer-events-auto text-slate-300 underline underline-offset-2 hover:text-slate-100"
            >
              How delays are traced
            </Link>
          </p>
        </div>
      )}
    </div>
  );
}
