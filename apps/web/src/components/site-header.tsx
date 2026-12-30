import Link from "next/link";
import { PAGE_WIDTH } from "@/lib/ui/widths";
import { SiteNav } from "./site-nav";

export { GITHUB_URL } from "./site-links";

/** The menu lines up with the page below it: "edge" or "full" for map pages, "wide" otherwise. */
export function SiteHeader({ width = "wide" }: { width?: "edge" | "full" | "wide" }) {
  return (
    <header
      className={`mx-auto flex w-full items-center justify-between gap-3 py-3.5 text-sm sm:py-5 ${PAGE_WIDTH[width]}`}
    >
      <Link href="/" className="rounded-md py-3 font-semibold tracking-tight sm:py-0">
        Ripple
      </Link>
      <SiteNav />
    </header>
  );
}
