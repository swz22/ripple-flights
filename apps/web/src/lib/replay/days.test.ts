import { describe, expect, it } from "vitest";
import { causeSentence, findReplayDay, REPLAY_DAYS } from "./days";

describe("replay days", () => {
  it("lists every exported day with a title and summary", () => {
    expect(REPLAY_DAYS.length).toBeGreaterThanOrEqual(5);
    for (const day of REPLAY_DAYS) {
      expect(day.title).toContain(day.place);
      expect(day.summary.spread_airports).toBeGreaterThan(0);
    }
  });

  it("finds a day by date", () => {
    expect(findReplayDay("2026-06-07")?.airport).toBe("DFW");
    expect(findReplayDay("1999-01-01")).toBeUndefined();
  });

  it("describes causes in plain English", () => {
    const day = findReplayDay("2026-06-07");
    if (!day) throw new Error("missing day");
    expect(causeSentence(day)).toBe(
      "At DFW, airlines blamed 34% of the delay on weather and air traffic control, " +
        "52% on planes arriving late, and 14% on their own operations.",
    );
  });
});
