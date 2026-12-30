import Link from "next/link";
import type React from "react";
import { SiteFooter } from "./site-footer";
import { SiteHeader } from "./site-header";

/** A "not found" page in the site's own style, with the menu and a few ways onward. */
export function NotFoundView({
  title,
  children,
  links,
}: {
  title: string;
  children: React.ReactNode;
  links: { href: string; label: string; note?: string }[];
}) {
  return (
    <>
      <SiteHeader />
      <main id="main" tabIndex={-1} className="mx-auto w-full max-w-2xl px-4 pt-16 pb-24 sm:px-6">
        <h1 className="text-3xl font-semibold tracking-tight text-balance sm:text-4xl">{title}</h1>
        <div className="mt-4 text-lg leading-relaxed text-muted">{children}</div>
        <ul className="mt-10 divide-y divide-current/10 border-y border-current/10">
          {links.map((link) => (
            <li key={link.href}>
              <Link
                href={link.href}
                className="group flex items-baseline justify-between gap-4 py-4 transition hover:text-foreground"
              >
                <span>
                  <span className="font-medium">{link.label}</span>
                  {link.note && (
                    <span className="mt-0.5 block text-sm text-muted">{link.note}</span>
                  )}
                </span>
                <span
                  aria-hidden="true"
                  className="text-muted transition group-hover:translate-x-0.5"
                >
                  →
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </main>
      <SiteFooter />
    </>
  );
}
