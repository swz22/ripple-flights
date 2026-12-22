import { describe, expect, it, vi } from "vitest";
import type { Aircraft } from "./aircraft";
import { MIN_SPACING_MS, RateLimitedError } from "./aircraft";
import { AircraftRounds, type RoundEvent } from "./rounds";

const plane = (hex: string) => ({ hex }) as Aircraft;

function setup(fetchArea: (area: number) => Promise<Aircraft[]>, areas = 3) {
  let clock = 1_000_000;
  const sleeps: number[] = [];
  const rounds = new AircraftRounds({
    areas,
    fetchArea,
    now: () => clock,
    sleep: async (ms) => {
      sleeps.push(ms);
      clock += ms;
    },
  });
  const advance = (ms: number) => {
    clock += ms;
  };
  return { rounds, sleeps, advance };
}

function collect(rounds: AircraftRounds) {
  const events: RoundEvent[] = [];
  const promise = rounds.subscribe((e) => events.push(e));
  return { events, promise };
}

describe("AircraftRounds", () => {
  it("sends each area as it arrives, spaced to respect the rate limit", async () => {
    const fetchArea = vi.fn(async (a: number) => [plane(`p${a}`)]);
    const { rounds, sleeps } = setup(fetchArea);
    const { events, promise } = collect(rounds);
    await promise;
    expect(events.map((e) => (e.type === "area" ? e.result.area : "done"))).toEqual([
      0,
      1,
      2,
      "done",
    ]);
    expect(sleeps).toEqual([MIN_SPACING_MS, MIN_SPACING_MS]);
  });

  it("shares one round between visitors who arrive together", async () => {
    const fetchArea = vi.fn(async (a: number) => [plane(`p${a}`)]);
    const { rounds } = setup(fetchArea);
    const a = collect(rounds);
    const b = collect(rounds);
    await Promise.all([a.promise, b.promise]);
    expect(fetchArea).toHaveBeenCalledTimes(3);
    expect(b.events.filter((e) => e.type === "area")).toHaveLength(3);
  });

  it("reuses a recent round instead of asking again", async () => {
    const fetchArea = vi.fn(async (a: number) => [plane(`p${a}`)]);
    const { rounds, advance } = setup(fetchArea);
    await collect(rounds).promise;
    advance(30_000);
    const later = collect(rounds);
    expect(later.promise).toBeNull();
    expect(later.events.at(-1)).toEqual({ type: "done" });
    expect(later.events.filter((e) => e.type === "area")).toHaveLength(3);
    expect(fetchArea).toHaveBeenCalledTimes(3);
  });

  it("sends the last round's planes at once while a new round runs, but not stale ones", async () => {
    const fetchArea = vi.fn(async (a: number) => [plane(`p${a}`)]);
    const { rounds, advance } = setup(fetchArea);
    await collect(rounds).promise;
    advance(100_000); // past the refresh interval, still recent enough to show
    const next = collect(rounds);
    expect(next.events.filter((e) => e.type === "area")).toHaveLength(3);
    await next.promise;
    advance(10 * 60_000); // now too old to show as live
    const late = collect(rounds);
    expect(late.events.filter((e) => e.type === "area")).toHaveLength(0);
    await late.promise;
  });

  it("stops and cools off when told to slow down", async () => {
    const fetchArea = vi
      .fn()
      .mockResolvedValueOnce([plane("a")])
      .mockRejectedValueOnce(new RateLimitedError("429"));
    const { rounds, advance } = setup(fetchArea);
    const first = collect(rounds);
    await first.promise;
    expect(first.events.at(-1)).toEqual({ type: "done", error: "paused" });
    expect(fetchArea).toHaveBeenCalledTimes(2);
    advance(2 * 60_000);
    const during = collect(rounds);
    expect(during.promise).toBeNull();
    expect(during.events.at(-1)).toEqual({ type: "done", error: "paused" });
    expect(fetchArea).toHaveBeenCalledTimes(2);
  });

  it("reports the feed as unavailable when most areas fail", async () => {
    const { rounds } = setup(async () => {
      throw new Error("timeout");
    });
    const { events, promise } = collect(rounds);
    await promise;
    expect(events).toEqual([{ type: "done", error: "unavailable" }]);
  });
});
