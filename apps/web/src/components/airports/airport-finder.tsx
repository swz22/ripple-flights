"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { MeterList } from "./meter-list";

export interface FinderAirport {
  code: string;
  city: string;
  name: string;
  lateShare: number;
  departures: number;
}

const SORTS = [
  { key: "late", label: "Most late" },
  { key: "name", label: "A–Z" },
  { key: "busy", label: "Busiest" },
] as const;
type SortKey = (typeof SORTS)[number]["key"];

const pct = (share: number) => `${(share * 100).toFixed(0)}%`;

const ORDER_TEXT: Record<SortKey, string> = {
  late: "most often late first",
  name: "A to Z by code",
  busy: "busiest first",
};

/** Matches the code, city or full airport name, ignoring case and accents. */
export function matchesAirport(airport: FinderAirport, query: string): boolean {
  const fold = (s: string) =>
    s
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase();
  const q = fold(query.trim());
  if (!q) return true;
  return [airport.code, airport.city, airport.name].some((field) => fold(field).includes(q));
}

/** Search and sort the 50 airports; the bars keep one scale whatever the order. */
export function AirportFinder({
  airports,
  nationalLateShare,
}: {
  airports: FinderAirport[];
  /** Share of all US departures that left late, marked on every bar. */
  nationalLateShare: number;
}) {
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<SortKey>("late");
  const max = Math.max(...airports.map((a) => a.lateShare));

  const rows = useMemo(() => {
    const found = airports.filter((a) => matchesAirport(a, query));
    const order: Record<SortKey, (a: FinderAirport, b: FinderAirport) => number> = {
      late: (a, b) => b.lateShare - a.lateShare,
      name: (a, b) => a.code.localeCompare(b.code),
      busy: (a, b) => b.departures - a.departures,
    };
    return found.sort(order[sort]);
  }, [airports, query, sort]);

  return (
    <div>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <label className="relative block w-full sm:max-w-xs">
          <span className="sr-only">Find an airport by code, city or name</span>
          <svg
            viewBox="0 0 20 20"
            aria-hidden="true"
            className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
          >
            <circle cx="8.5" cy="8.5" r="5.5" />
            <path d="m13 13 4 4" strokeLinecap="round" />
          </svg>
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Find an airport: SEA, Denver…"
            autoComplete="off"
            className="h-11 w-full rounded-lg border border-current/15 bg-transparent pr-3 pl-9 text-sm placeholder:text-muted"
          />
        </label>
        <fieldset className="flex items-center gap-1">
          <legend className="sr-only">Sort airports</legend>
          {SORTS.map((s) => (
            <button
              key={s.key}
              type="button"
              aria-pressed={sort === s.key}
              onClick={() => setSort(s.key)}
              className={`h-9 rounded-md px-3 text-sm transition ${
                sort === s.key
                  ? "bg-current/10 font-medium text-foreground"
                  : "text-muted hover:text-foreground"
              }`}
            >
              {s.label}
            </button>
          ))}
        </fieldset>
      </div>

      <p aria-live="polite" className="mt-4 text-sm text-muted">
        {query.trim()
          ? `${rows.length} of ${airports.length} airports match "${query.trim()}".`
          : `${airports.length} airports, ${ORDER_TEXT[sort]}.`}
      </p>

      <div className="mt-4">
        {rows.length > 0 ? (
          <MeterList
            label="Airports"
            max={max}
            twoColumns={rows.length > 6}
            ordered
            reference={{
              value: nationalLateShare,
              label: `US average: ${pct(nationalLateShare)} of departures left late`,
            }}
            rows={rows.map((a) => ({
              code: a.code,
              value: a.lateShare,
              figure: `${pct(a.lateShare)} late`,
              // Volume only when sorting by it, so it doesn't read as the ranking.
              detail:
                sort === "busy" ? `${a.departures.toLocaleString("en-US")} departures` : undefined,
              href: `/airports/${a.code}`,
            }))}
          />
        ) : (
          <p className="rounded-xl border border-current/10 p-5 text-sm leading-relaxed">
            None of the 50 busiest airports match that. Smaller airports appear as destinations on
            these pages and in{" "}
            <Link href="/explore" className="underline underline-offset-4">
              Explore
            </Link>
            .
          </p>
        )}
      </div>
    </div>
  );
}
