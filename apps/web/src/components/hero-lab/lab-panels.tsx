"use client";

import type { HeroData } from "@/lib/replay/hero-data";
import {
  CometRipples,
  CometRipplesMap,
  Comets,
  DotMatrixRipples,
  InkBloom,
  MapRipples,
} from "./designs";

const DESIGNS = [
  {
    id: "comet-ripples-map",
    name: "6. Comets and ripples on the map",
    note: "Luminous comets fly the 120 biggest delayed routes; where each lands, water-like rings and a brief splash of light spread out. Airports the delay reached stay softly lit.",
    Component: CometRipplesMap,
  },
  {
    id: "comet-ripples",
    name: "5. Comets that make ripples (1 + 2 + 3 combined)",
    note: "The dot-matrix US. The 120 biggest delayed flights streak out along their real routes, and where each one lands, a ripple spreads through the dots.",
    Component: CometRipples,
  },
  {
    id: "dot-matrix",
    name: "1. Dot-matrix + ripple rings",
    note: "The US as a grid of dots. A wave spreads from DFW, then each airport sends out its own ripple at the real time delay reached it.",
    Component: DotMatrixRipples,
  },
  {
    id: "map-ripples",
    name: "2. Ripple rings on the map",
    note: "The same cascade of ripples on the solid map.",
    Component: MapRipples,
  },
  {
    id: "comets",
    name: "3. Comets",
    note: "The biggest delayed flights travel their real routes as comets with short fading tails; destinations pulse as they land.",
    Component: Comets,
  },
  {
    id: "ink-bloom",
    name: "4. Ink bloom",
    note: "A soft glow spreads across the country as delay reaches each airport, held inside the coastline.",
    Component: InkBloom,
  },
];

export function LabPanels({
  data,
  outline,
  borders,
}: {
  data: HeroData;
  outline: string;
  borders: string;
}) {
  return (
    <main className="theme-dark min-h-screen bg-[#060a14] px-6 py-10">
      <div className="mx-auto max-w-6xl">
        <h1 className="text-2xl font-semibold tracking-tight">Home page hero options</h1>
        <p className="mt-2 text-sm text-slate-400">
          All four use June 7, 2026 at DFW. Each plays the day in 9 seconds, holds, then loops.
          Hidden page: not linked from the site.
        </p>
        <div className="mt-8 space-y-14">
          {DESIGNS.map(({ id, name, note, Component }) => (
            <section key={id} id={id} aria-labelledby={`${id}-title`}>
              <h2 id={`${id}-title`} className="text-lg font-medium">
                {name}
              </h2>
              <p className="mt-1 max-w-3xl text-sm text-slate-400">{note}</p>
              <div className="mt-4 aspect-[975/610] w-full overflow-hidden rounded-2xl border border-white/10 bg-[#060a14]">
                <Component data={data} outline={outline} borders={borders} />
              </div>
            </section>
          ))}
        </div>
      </div>
    </main>
  );
}
