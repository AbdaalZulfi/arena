import { describe, expect, it } from "vitest";

import { seasonClock } from "../src/season/countdown";

const now = Date.parse("2026-12-17T08:00:00Z");

describe("seasonClock", () => {
  it("counts down in days and a clock", () => {
    expect(seasonClock("2027-01-30T20:00:00Z", null, now)).toEqual({ kind: "counting", lastWeek: false, days: 44, clock: "12:00:00" });
  });

  it("gets loud in the last seven days", () => {
    const c = seasonClock("2026-12-24T08:00:00Z", null, now);
    expect(c).toEqual({ kind: "counting", lastWeek: true, days: 7, clock: "00:00:00" });
    expect(seasonClock("2026-12-24T08:00:01Z", null, now)).toMatchObject({ lastWeek: false });
  });

  it("shows the last day as a clock alone", () => {
    expect(seasonClock("2026-12-17T09:01:05Z", null, now)).toEqual({ kind: "counting", lastWeek: true, days: 0, clock: "01:01:05" });
  });

  it("is held open by a tournament once past its date", () => {
    expect(seasonClock("2026-12-16T08:00:00Z", null, now)).toEqual({ kind: "held" });
  });

  it("shows nothing for an ended season or one without a date", () => {
    expect(seasonClock("2027-01-30T20:00:00Z", "2026-12-16T08:00:00Z", now)).toEqual({ kind: "none" });
    expect(seasonClock(null, null, now)).toEqual({ kind: "none" });
    expect(seasonClock("not a date", null, now)).toEqual({ kind: "none" });
  });
});
