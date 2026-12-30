"use client";

import { usePathname } from "next/navigation";
import { NotFoundView } from "@/components/not-found-view";
import { REPLAY_DAYS } from "@/lib/replay/days";

/**
 * One "not found" page for the whole site, so it keeps a true 404 status. (A per-section
 * one is rendered inside the streamed part of the page, after a 200 status has been sent.)
 * It reads the address to give airport and replay links a more useful answer.
 */
export default function NotFound() {
  const pathname = usePathname() ?? "";

  if (pathname.startsWith("/airports/")) {
    return (
      <NotFoundView
        title="No page for that airport"
        links={[
          {
            href: "/airports",
            label: "Browse the 50 airports",
            note: "Ranked by how often departures leave late",
          },
          {
            href: "/explore",
            label: "Explore 2026",
            note: "Every day, the monthly trends and the airlines",
          },
        ]}
      >
        <p>
          Ripple has detailed pages for the 50 busiest US airports. Smaller airports still appear in
          the data, as destinations on those pages and in Explore.
        </p>
      </NotFoundView>
    );
  }

  if (pathname.startsWith("/replay/")) {
    return (
      <NotFoundView
        title="No replay for that day"
        links={REPLAY_DAYS.map((day) => ({
          href: `/replay/${day.date}`,
          label: day.title,
          note: day.kicker,
        }))}
      >
        <p>Ripple replays five days when one airport's delays spread across the country.</p>
      </NotFoundView>
    );
  }

  return (
    <NotFoundView
      title="This page doesn't exist"
      links={[
        { href: "/", label: "Home", note: "How one airport's bad day spreads across the country" },
        { href: `/replay/${REPLAY_DAYS[0].date}`, label: "Delay replays" },
        { href: "/live", label: "Live map" },
        { href: "/airports", label: "Airports" },
        { href: "/explore", label: "Explore 2026" },
      ]}
    >
      <p>The link may be mistyped, or the page may have moved.</p>
    </NotFoundView>
  );
}
