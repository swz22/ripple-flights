import { type NextRequest, NextResponse } from "next/server";

/**
 * Airport codes are uppercase, so send /airports/dfw to /airports/DFW instead of a 404.
 * Done here, before any cached page is used: redirecting inside the page let the
 * lowercase address's cached response collide with the real page on case-insensitive
 * file systems.
 */
export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const code = pathname.slice("/airports/".length);
  if (code !== code.toUpperCase()) {
    const url = request.nextUrl.clone();
    url.pathname = `/airports/${code.toUpperCase()}`;
    return NextResponse.redirect(url, 308);
  }
  return NextResponse.next();
}

// Only airport pages with a lowercase letter in the code ever reach this.
export const config = { matcher: "/airports/:code([^/]*[a-z][^/]*)" };
