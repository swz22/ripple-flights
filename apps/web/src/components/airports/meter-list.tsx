import Link from "next/link";
import type React from "react";
import { airportCity } from "@/lib/analytics/data";

interface MeterRow {
  code: string;
  value: number;
  /** Shown on the right, e.g. "31% late". */
  figure: string;
  /** Shown under the name, e.g. "6,221 flights". */
  detail?: string;
  href?: string;
}

/** A name, a bar and a figure per row, with bars aligned. Bars share one scale. */
export function MeterList({
  rows,
  max,
  label,
  twoColumns = false,
  ordered = false,
  reference,
  bars = true,
}: {
  rows: MeterRow[];
  max: number;
  label: string;
  /** On wider screens, split into two columns that read top to bottom, so rank order holds. */
  twoColumns?: boolean;
  /** A ranking: announced as a numbered list. */
  ordered?: boolean;
  /** A value to mark on every bar, e.g. the US average, with its label. */
  reference?: { value: number; label: string };
  /** False for lists whose values are too close for bars to say anything. */
  bars?: boolean;
}) {
  const half = Math.ceil(rows.length / 2);
  const List = ordered ? "ol" : "ul";
  const refAt = reference ? `${Math.min(100, (reference.value / max) * 100)}%` : null;
  return (
    <>
      {reference && (
        <p className="mb-3 flex items-center gap-2 text-xs text-muted">
          <span aria-hidden="true" className="h-3 w-0.5 rounded-full bg-current" />
          {reference.label}
        </p>
      )}
      <List
        aria-label={label}
        className={twoColumns ? "grid gap-x-10 gap-y-3 md:grid-flow-col" : "space-y-3"}
        style={twoColumns ? ({ "--rows": half } as React.CSSProperties) : undefined}
      >
        {rows.map((row) => {
          const name = (
            <>
              <span className="font-medium">{row.code}</span>{" "}
              <span className="text-muted">{airportCity(row.code)}</span>
            </>
          );
          return (
            <li key={row.code} className="relative text-sm">
              <div className="flex items-baseline justify-between gap-3">
                <span className="truncate">
                  {row.href ? (
                    // The ::after covers the whole row (name, figure and bar) and a little of
                    // the gap around it, so the tap target is the row, not just the name.
                    <Link
                      href={row.href}
                      className="underline decoration-current/25 underline-offset-4 after:absolute after:-inset-x-1 after:-inset-y-1.5 after:content-[''] hover:decoration-current"
                    >
                      {name}
                    </Link>
                  ) : (
                    name
                  )}
                  {row.detail && <span className="ml-2 text-xs text-muted">{row.detail}</span>}
                </span>
                <span className="shrink-0 tabular-nums">{row.figure}</span>
              </div>
              <div
                className={`relative mt-1.5 h-1.5 rounded-full bg-current/10 ${bars ? "" : "hidden"}`}
              >
                <div
                  className="h-1.5 rounded-full bg-[#257de0] dark:bg-[#338ced]"
                  style={{ width: `${Math.max(2, (row.value / max) * 100)}%` }}
                />
                {refAt && (
                  <span
                    aria-hidden="true"
                    className="absolute -top-1 h-3.5 w-0.5 -translate-x-1/2 rounded-full bg-foreground/70"
                    style={{ left: refAt }}
                  />
                )}
              </div>
            </li>
          );
        })}
      </List>
    </>
  );
}
