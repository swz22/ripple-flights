import { outlineSvg } from "@/lib/replay/outline-svg";

/** A plain US outline for small maps, built once and cached by browsers. */
export async function GET() {
  return new Response(outlineSvg(), {
    headers: { "Content-Type": "image/svg+xml", "Cache-Control": "public, max-age=86400" },
  });
}
