import type { AirportEventKind } from "@/lib/live/faa";

type RGB = [number, number, number];

/** Reserved status colours (always paired with an icon and a label, never colour alone). */
export const STATUS_RGB: Record<AirportEventKind, RGB> = {
  ground_stop: [220, 60, 61], // critical
  ground_delay: [241, 138, 89], // serious
  departure_delay: [251, 179, 21], // warning
  arrival_delay: [251, 179, 21], // warning
};

export const STATUS_ICON: Record<AirportEventKind, string> = {
  ground_stop: "■",
  ground_delay: "▲",
  departure_delay: "●",
  arrival_delay: "●",
};

export const rgb = (c: RGB) => `rgb(${c[0]} ${c[1]} ${c[2]})`;
