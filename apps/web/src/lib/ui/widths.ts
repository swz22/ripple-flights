/**
 * The three page widths used across the site, so content and menu always line up.
 * - full: maps, where every pixel of width helps (live map, home hero)
 * - wide: dashboards, which use the width for side-by-side sections
 * - reading: prose, where lines of 60-75 characters are easiest to read
 */
export const PAGE_WIDTH = {
  full: "max-w-[1600px] px-4 sm:px-6",
  wide: "max-w-7xl px-4 sm:px-6",
  reading: "max-w-2xl px-6",
} as const;

export type PageWidth = keyof typeof PAGE_WIDTH;
