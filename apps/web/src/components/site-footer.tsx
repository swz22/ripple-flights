import Link from "next/link";
import { PAGE_WIDTH, type PageWidth } from "@/lib/ui/widths";
import { GITHUB_URL } from "./site-header";

export const PORTFOLIO_URL = "https://johnmkim.vercel.app";

export function SiteFooter({ width = "wide" }: { width?: PageWidth }) {
  const link = "underline-offset-4 hover:text-foreground hover:underline";
  return (
    <footer className="mt-auto border-t border-current/10">
      <div
        className={`mx-auto flex w-full flex-col gap-2 py-8 text-xs text-muted sm:flex-row sm:items-center sm:justify-between ${PAGE_WIDTH[width]}`}
      >
        <p>
          Ripple is a portfolio project by{" "}
          <a href={PORTFOLIO_URL} className={link}>
            John Kim
          </a>
          .{" "}
          <Link href="/about" className={link}>
            How it's built
          </Link>{" "}
          ·{" "}
          <a href={GITHUB_URL} className={link}>
            Source on GitHub
          </a>
        </p>
        <p>
          Data: Bureau of Transportation Statistics, FAA,{" "}
          <a href="https://adsb.fi" className={link}>
            adsb.fi
          </a>
          , OurAirports
        </p>
      </div>
    </footer>
  );
}
