import { describe, expect, it } from "vitest";
import {
  endsAtLabel,
  localWeekdayHour,
  type NormalTable,
  normalAt,
  normalSentence,
} from "./normal";

// Tuesday December 22, 2026, 18:00 UTC = 11 AM in Phoenix (no daylight saving there).
const WHEN = new Date("2026-12-22T18:00:00Z");

const cells = Array.from({ length: 7 * 24 }, () => null as number | null);
cells[1 * 24 + 11] = 0.18; // Tuesday 11 AM
const TABLE: NormalTable = { PHX: { tz: "America/Phoenix", overall: 0.33, cells } };

describe("localWeekdayHour", () => {
  it("uses the airport's own time zone", () => {
    expect(localWeekdayHour(WHEN, "America/Phoenix")).toEqual({ weekday: 1, hour: 11 });
    expect(localWeekdayHour(WHEN, "America/New_York")).toEqual({ weekday: 1, hour: 13 });
    // Already Wednesday in Guam.
    expect(localWeekdayHour(WHEN, "Pacific/Guam").weekday).toBe(2);
  });
});

describe("normalAt", () => {
  it("finds the matching weekday and hour", () => {
    expect(normalAt(TABLE, "PHX", WHEN)).toEqual({
      weekday: 1,
      hour: 11,
      share: 0.18,
      overall: 0.33,
    });
  });

  it("returns null for unknown airports or hours with too few flights", () => {
    expect(normalAt(TABLE, "XYZ", WHEN)).toBeNull();
    expect(normalAt(TABLE, "PHX", new Date("2026-12-22T10:00:00Z"))).toBeNull();
  });
});

describe("normalSentence", () => {
  it("reads naturally", () => {
    const n = normalAt(TABLE, "PHX", WHEN);
    if (!n) throw new Error("expected a value");
    expect(normalSentence("PHX", n)).toBe(
      "Unusual for this hour: normally only 18% of PHX departures leave late on Tuesdays at 11 AM local time.",
    );
    expect(normalSentence("PHX", { ...n, share: 0.4 })).toBe(
      "Often a slow hour: 40% of PHX departures leave late on Tuesdays at 11 AM local time, even normally.",
    );
  });
});

describe("endsAtLabel", () => {
  const now = new Date("2026-12-22T18:00:00Z"); // 11 AM in Phoenix

  it("uses the airport's own clock", () => {
    expect(endsAtLabel("2026-12-22T23:30:00Z", "America/Phoenix", now)).toBe("4:30 PM MST");
  });

  it("says tomorrow when the end is past midnight there", () => {
    expect(endsAtLabel("2026-12-23T08:59:00Z", "America/Phoenix", now)).toBe(
      "1:59 AM MST tomorrow",
    );
  });
});
