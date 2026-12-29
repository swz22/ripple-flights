import Link from "next/link";
import { REPLAY_DAYS } from "@/lib/replay/days";
import { PAGE_WIDTH } from "@/lib/ui/widths";

export const GITHUB_URL = "https://github.com/swz22/ripple-flights";

/** The menu lines up with the page below it: "edge" or "full" for map pages, "wide" otherwise. */
export function SiteHeader({ width = "wide" }: { width?: "edge" | "full" | "wide" }) {
  const link =
    "rounded-md px-1 py-1 text-[13px] text-muted transition hover:text-foreground focus-visible:outline-2 focus-visible:outline-sky-400 sm:px-2 sm:text-sm";
  return (
    <header
      className={`mx-auto flex w-full items-center justify-between py-5 text-sm ${PAGE_WIDTH[width]}`}
    >
      <Link href="/" className="font-semibold tracking-tight">
        Ripple
      </Link>
      <nav aria-label="Main" className="flex flex-wrap items-center justify-end sm:gap-x-3">
        <Link href={`/replay/${REPLAY_DAYS[0].date}`} className={link}>
          Replays
        </Link>
        <Link href="/live" className={link}>
          Live
        </Link>
        <Link href="/airports" className={link}>
          Airports
        </Link>
        <Link href="/explore" className={link}>
          Explore
        </Link>
        <Link href="/about" className={link}>
          <span className="sm:hidden">About</span>
          <span className="hidden sm:inline">How it's built</span>
        </Link>
        {/* Hidden on phones to keep the menu on one line; linked from the About page too. */}
        <a href={GITHUB_URL} className={`${link} hidden sm:inline`}>
          GitHub
        </a>
      </nav>
    </header>
  );
}
