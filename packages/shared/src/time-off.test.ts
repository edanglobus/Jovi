// Spec: agent-os/specs/2026-12-26-0100-team-notes-days-off (B624)
import { describe, expect, it } from "vitest";
import { addTimeOff, type TimeOff } from "./contract/team";
import { offDayText, offOn, offWithin } from "./time-off";

const DANI = "0193b6a0-7c00-7000-8000-0000000000a1";
const MIKE = "0193b6a0-7c00-7000-8000-0000000000a2";
const week: TimeOff = {
  id: "0193b6a0-7c00-7000-8000-0000000000f1",
  userId: DANI,
  firstDay: "2026-12-28",
  lastDay: "2027-01-02",
};

describe("days off", () => {
  it.each([
    ["the day before", "2026-12-27", null],
    ["the first day", "2026-12-28", week],
    ["the last day, in the next year", "2027-01-02", week],
    ["the day after", "2027-01-03", null],
  ])("Given %s, then the rule says if they are off", (_, day, answer) => {
    expect(offOn([week], DANI, day)).toBe(answer);
    expect(offOn([week], MIKE, day)).toBeNull();
  });

  it("Given a span of days, then it has the tech's days off that touch it", () => {
    const within = (from: string, to: string, userId = DANI) =>
      offWithin([week], userId, { from, to });

    expect(within("2026-12-20", "2026-12-28")).toEqual([week]);
    expect(within("2027-01-02", "2027-01-08")).toEqual([week]);
    expect(within("2026-12-20", "2026-12-27")).toEqual([]);
    expect(within("2027-01-03", "2027-01-09")).toEqual([]);
    expect(within("2026-12-28", "2026-12-28", MIKE)).toEqual([]);
  });

  it("Given a day, then it reads as a short day of the month", () => {
    expect(offDayText("2026-12-28")).toBe("Dec 28");
  });

  it("Given a last day before the first, or more than a year, then the request is refused; one day and a full year are taken", () => {
    const parse = (firstDay: string, lastDay: string) =>
      addTimeOff.body.safeParse({ ...week, firstDay, lastDay }).success;

    expect(parse("2026-12-28", "2026-12-27")).toBe(false);
    expect(parse("2026-12-28", "2027-12-29")).toBe(false);
    expect(parse("2026-12-28", "2026-12-28")).toBe(true);
    expect(parse("2026-12-28", "2027-12-28")).toBe(true);
  });
});
