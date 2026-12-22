/**
 * Runs rounds of adsb.fi requests, one area at a time, and shares the results.
 *
 * - Only one round runs at a time; every visitor listens to the same round.
 * - Each area is passed to listeners the moment it arrives, so the map fills in
 *   busiest-areas-first within seconds instead of after the whole ~25 s round.
 * - The last round's areas are kept and sent straight away to new visitors while a
 *   newer round runs, as long as they're recent enough to show as live.
 * - If adsb.fi says to slow down, rounds stop for a cool-off period.
 */

import type { Aircraft } from "./aircraft";
import { MIN_SPACING_MS, RateLimitedError } from "./aircraft";

export interface AreaResult {
  area: number;
  fetchedAt: number;
  aircraft: Aircraft[];
}

export type RoundEvent = { type: "area"; result: AreaResult } | { type: "done"; error?: string };

interface Deps {
  areas: number;
  fetchArea: (area: number) => Promise<Aircraft[]>;
  now?: () => number;
  sleep?: (ms: number) => Promise<void>;
  /** A round younger than this is reused instead of starting a new one. */
  refreshMs?: number;
  /** Older area results aren't sent, so stale planes never show as live. */
  maxAgeMs?: number;
  coolOffMs?: number;
}

export class AircraftRounds {
  private latest = new Map<number, AreaResult>();
  private lastRoundStarted = 0;
  private current: { listeners: Set<(e: RoundEvent) => void>; promise: Promise<void> } | null =
    null;
  private pausedUntil = 0;
  private readonly now: () => number;
  private readonly sleep: (ms: number) => Promise<void>;
  private readonly refreshMs: number;
  private readonly maxAgeMs: number;
  private readonly coolOffMs: number;

  constructor(private readonly deps: Deps) {
    this.now = deps.now ?? Date.now;
    this.sleep = deps.sleep ?? ((ms) => new Promise((r) => setTimeout(r, ms)));
    this.refreshMs = deps.refreshMs ?? 90_000;
    this.maxAgeMs = deps.maxAgeMs ?? 5 * 60_000;
    this.coolOffMs = deps.coolOffMs ?? 5 * 60_000;
  }

  /**
   * Sends recent areas at once, then new areas as they arrive, then "done".
   * Returns the running round's promise (or null) so the caller can keep it alive.
   */
  subscribe(listener: (e: RoundEvent) => void): Promise<void> | null {
    const now = this.now();
    for (const result of this.latest.values()) {
      if (now - result.fetchedAt <= this.maxAgeMs) listener({ type: "area", result });
    }
    if (now < this.pausedUntil) {
      listener({ type: "done", error: "paused" });
      return null;
    }
    if (!this.current && now - this.lastRoundStarted < this.refreshMs) {
      listener({ type: "done" });
      return null;
    }
    if (!this.current) this.startRound();
    const round = this.current as NonNullable<typeof this.current>;
    round.listeners.add(listener);
    return round.promise;
  }

  private startRound() {
    const listeners = new Set<(e: RoundEvent) => void>();
    const emit = (e: RoundEvent) => {
      for (const l of listeners) l(e);
    };
    this.lastRoundStarted = this.now();
    const promise = (async () => {
      let failed = 0;
      let error: string | undefined;
      for (let area = 0; area < this.deps.areas; area++) {
        if (area > 0) await this.sleep(MIN_SPACING_MS);
        try {
          const aircraft = await this.deps.fetchArea(area);
          const result = { area, fetchedAt: this.now(), aircraft };
          this.latest.set(area, result);
          emit({ type: "area", result });
        } catch (err) {
          if (err instanceof RateLimitedError) {
            // Told to slow down or blocked: stop asking for a while.
            this.pausedUntil = this.now() + this.coolOffMs;
            error = "paused";
            break;
          }
          failed++;
        }
      }
      if (!error && failed > this.deps.areas / 2) error = "unavailable";
      emit({ type: "done", error });
      this.current = null;
    })();
    this.current = { listeners, promise };
  }
}
