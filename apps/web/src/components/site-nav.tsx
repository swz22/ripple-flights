"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { REPLAY_DAYS } from "@/lib/replay/days";
import { GITHUB_URL } from "./site-links";

const ITEMS = [
  { href: `/replay/${REPLAY_DAYS[0].date}`, section: "/replay", label: "Replays" },
  { href: "/live", section: "/live", label: "Live" },
  { href: "/airports", section: "/airports", label: "Airports" },
  { href: "/explore", section: "/explore", label: "Explore" },
  { href: "/about", section: "/about", label: "About" },
];

const LINK =
  "rounded-md px-1 py-3 text-[13px] text-muted transition hover:text-foreground sm:px-2 sm:py-1 sm:text-sm";

/** The site menu. The current section is marked for screen readers and drawn brighter. */
export function SiteNav() {
  const pathname = usePathname();
  return (
    <nav aria-label="Main" className="flex flex-wrap items-center justify-end sm:gap-x-3">
      {ITEMS.map((item) => {
        const current = pathname === item.section || pathname.startsWith(`${item.section}/`);
        return (
          <Link
            key={item.section}
            href={item.href}
            aria-current={current ? "page" : undefined}
            className={`${LINK} ${current ? "text-foreground underline decoration-sky-400 decoration-2 underline-offset-[6px]" : ""}`}
          >
            {item.label}
          </Link>
        );
      })}
      {/* Hidden on phones to keep the menu on one line; linked from the About page too. */}
      <a href={GITHUB_URL} className={`${LINK} hidden sm:inline`}>
        GitHub
      </a>
    </nav>
  );
}
