"use client";

import { useEffect, useState } from "react";

export interface ContentsItem {
  id: string;
  label: string;
}

/**
 * "On this page": a sticky list beside the text on large screens, with the section being
 * read marked (for screen readers too); a collapsible list under the intro elsewhere.
 */
export function ContentsNav({
  items,
  variant,
}: {
  items: ContentsItem[];
  variant: "side" | "inline";
}) {
  const [current, setCurrent] = useState<string | null>(null);

  useEffect(() => {
    if (variant !== "side") return;
    // The section being read is the last one whose heading has passed the top third of the
    // screen; above the first section, none is marked.
    let frame = 0;
    const update = () => {
      frame = 0;
      const line = window.innerHeight / 3;
      let found: string | null = null;
      for (const item of items) {
        const el = document.getElementById(item.id);
        if (el && el.getBoundingClientRect().top <= line) found = item.id;
      }
      setCurrent(found);
    };
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };
    update();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
    };
  }, [items, variant]);

  const list = (
    <ul
      className={
        variant === "side"
          ? "mt-4 space-y-2.5 border-l border-current/10 text-sm"
          : "mt-3 grid gap-x-6 gap-y-2 text-sm sm:grid-cols-2"
      }
    >
      {items.map((item) => {
        const active = variant === "side" && current === item.id;
        return (
          <li key={item.id}>
            <a
              href={`#${item.id}`}
              aria-current={active ? "location" : undefined}
              className={
                variant === "side"
                  ? `-ml-px block border-l pl-4 transition-colors hover:border-current hover:text-foreground ${
                      active ? "border-sky-500 text-foreground" : "border-transparent text-muted"
                    }`
                  : "text-muted underline-offset-4 hover:text-foreground hover:underline"
              }
            >
              {item.label}
            </a>
          </li>
        );
      })}
    </ul>
  );

  if (variant === "inline") {
    return (
      <nav aria-label="On this page" className="mt-8 rounded-xl border border-current/10 lg:hidden">
        <details>
          <summary className="cursor-pointer px-4 py-3 text-sm font-medium">On this page</summary>
          <div className="px-4 pb-4">{list}</div>
        </details>
      </nav>
    );
  }
  return (
    <nav aria-label="On this page" className="hidden lg:block">
      <div className="sticky top-8 pt-1">
        <p className="text-xs font-medium uppercase tracking-[0.2em] text-muted">On this page</p>
        {list}
      </div>
    </nav>
  );
}
