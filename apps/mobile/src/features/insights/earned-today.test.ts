// Spec: agent-os/specs/2026-12-27-1335-today-talks (B864): what a tech earned today.
import type { OwnWeek } from "@jovi/shared";
import { describe, expect, it, vi } from "vitest";
import { earnedToday, earnedTodayOptions } from "./earned-today";

const DAYS = ["21", "22", "23", "24", "25", "26", "27"].map((day) => `2026-12-${day}`);
/** Pay in cents of each closed job, by day. */
const week = (pay: Record<string, number[]>, timeZone = "America/Chicago") =>
  ({
    timeZone,
    days: DAYS.map((day) => ({
      day,
      earningsCents: (pay[day] ?? []).reduce((sum, one) => sum + one, 0),
      jobs: (pay[day] ?? []).map((earningsCents, index) => ({
        jobId: `${timeZone}-${earningsCents}`,
        closedAt: `${day}T1${9 - index}:00:00.000Z`,
      })),
    })),
  }) as unknown as OwnWeek;
const sumOf = (...args: Parameters<typeof earnedToday>) => {
  const earned = earnedToday(...args);
  return earned && { earningsCents: earned.earningsCents, jobsDone: earned.jobs.length };
};
const read = (data: OwnWeek | { refused: "not_found" } | undefined, isFailed = false) => ({
  data,
  isFailed,
});

// Tuesday 11:50 PM in Chicago, already Wednesday in New York.
const NIGHT = new Date("2026-12-23T05:50:00.000Z");
const AFTER_MIDNIGHT = new Date("2026-12-23T06:01:00.000Z");
const mine = week({ "2026-12-21": [9900], "2026-12-22": [9100, 4550] });

describe("earned today", () => {
  it("Given two jobs closed today, then only their pay is summed", () => {
    expect(sumOf([read(mine)], NIGHT)).toEqual({ earningsCents: 13650, jobsDone: 2 });
  });

  it("Given midnight has passed, then the day starts at $0, also with a week read before it", () => {
    expect(sumOf([read(mine)], AFTER_MIDNIGHT)).toEqual({ earningsCents: 0, jobsDone: 0 });
  });

  it("Given the week read before midnight on Sunday, then Monday starts at $0 too", () => {
    const monday = new Date("2026-12-28T07:00:00.000Z");

    expect(sumOf([read(mine)], monday)).toEqual({ earningsCents: 0, jobsDone: 0 });
  });

  it("Given two employers in different time zones, then each one's own today is summed", () => {
    const east = week({ "2026-12-22": [70000], "2026-12-23": [1000] }, "America/New_York");

    expect(sumOf([read(mine), read(east)], NIGHT)).toEqual({
      earningsCents: 14650,
      jobsDone: 3,
    });
  });

  it("Given jobs at two employers, then they are listed last closed first, each with its own time zone", () => {
    const east = week({ "2026-12-23": [1000] }, "America/New_York");

    const jobs = earnedToday([read(mine), read(east)], NIGHT)?.jobs ?? [];

    expect(jobs.map(({ jobId, timeZone }) => [jobId, timeZone])).toEqual([
      ["America/New_York-1000", "America/New_York"],
      ["America/Chicago-9100", "America/Chicago"],
      ["America/Chicago-4550", "America/Chicago"],
    ]);
  });

  it("Given one week not read or failed, then there is no sum, never a part of one", () => {
    expect(sumOf([read(mine), read(undefined)], NIGHT)).toBeNull();
    expect(sumOf([read(mine), read(mine, true)], NIGHT)).toBeNull();
  });

  it("Given a business that refuses, then the others are summed; with none left there is no sum", () => {
    const gone = read({ refused: "not_found" });

    expect(sumOf([gone, read(mine)], NIGHT)?.earningsCents).toBe(13650);
    expect(sumOf([gone], NIGHT)).toBeNull();
    expect(sumOf([], NIGHT)).toBeNull();
  });
});

describe("reading it again", () => {
  const every = (view: { isFront: boolean; isFocused: boolean }) =>
    earnedTodayOptions({ call: vi.fn(), userId: "me", businessId: "a", ...view }).refetchInterval;

  it("Given Today is in front, then it is read again each minute; behind another page or app it is not", () => {
    expect(every({ isFront: true, isFocused: true })).toBe(60_000);
    expect(every({ isFront: true, isFocused: false })).toBe(false);
    expect(every({ isFront: false, isFocused: true })).toBe(false);
  });
});
