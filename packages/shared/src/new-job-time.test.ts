// Spec: agent-os/specs/2027-01-02-0945-new-job-and-who-goes (Other time)
import { describe, expect, it } from "vitest";
import {
  addMonths,
  CLOCK_MINUTES,
  clockHours,
  clockParts,
  minuteOf,
  pickMonth,
  timeAhead,
  timeToOpen,
} from "./new-job-time";

const NY = "America/New_York";
/** 2:09 PM in New York, a Saturday. */
const NOW = new Date("2027-01-02T19:09:00.000Z");
const nothing = { when: "now", scheduledAt: null } as const;

describe("where Other time opens", () => {
  it("Given Now, then on the next whole hour of the business", () => {
    expect(timeToOpen(nothing, NOW, NY)).toEqual({ day: "2027-01-02", minute: 15 * 60 });
  });
  it("Given 11:30 PM, then on midnight of the next day", () => {
    const late = new Date("2027-01-03T04:30:00.000Z");
    expect(timeToOpen(nothing, late, NY)).toEqual({ day: "2027-01-03", minute: 0 });
  });
  it("Given a picked time, then on that one, on a step of 5 minutes", () => {
    const picked = { when: "scheduled", scheduledAt: "2027-01-05T14:47:00.000Z" } as const;
    expect(timeToOpen(picked, NOW, NY)).toEqual({ day: "2027-01-05", minute: 9 * 60 + 45 });
  });
});

describe("what was picked", () => {
  it("Given a time ahead, then it is that time in UTC", () => {
    const at = timeAhead({ day: "2027-01-05", minute: 9 * 60 + 45 }, NOW, NY);
    expect(at).toBe("2027-01-05T14:45:00.000Z");
  });
  it("Given a time that has passed today, then the next 5 minutes ahead", () => {
    expect(timeAhead({ day: "2027-01-02", minute: 60 }, NOW, NY)).toBe("2027-01-02T19:10:00.000Z");
  });
  it("Given the night the clocks go forward, then a time that isn't there is still one ahead", () => {
    const before = new Date("2027-03-14T05:00:00.000Z");
    const at = timeAhead({ day: "2027-03-14", minute: 2 * 60 + 30 }, before, NY);
    expect(Date.parse(at)).toBeGreaterThan(before.getTime());
  });
});

describe("the clock", () => {
  it("Given each step of a day, then its parts make the same minute again, on both clocks", () => {
    for (let minute = 0; minute < 24 * 60; minute += 5) {
      expect(minuteOf(clockParts(minute))).toBe(minute);
      expect(minuteOf(clockParts(minute, true))).toBe(minute);
    }
  });
  it("Given midnight and noon, then both are 12", () => {
    expect(clockParts(0)).toEqual({ hour: 12, minute: 0, half: "AM" });
    expect(clockParts(12 * 60)).toEqual({ hour: 12, minute: 0, half: "PM" });
    expect(clockParts(13 * 60, true)).toEqual({ hour: 13, minute: 0, half: null });
  });
  it("Given the lists, then 12 comes first, or 0 on a 24-hour clock", () => {
    expect(clockHours().slice(0, 3)).toEqual([12, 1, 2]);
    expect(clockHours(true)).toHaveLength(24);
    expect(CLOCK_MINUTES).toEqual([0, 5, 10, 15, 20, 25, 30, 35, 40, 45, 50, 55]);
  });
});

describe("the month", () => {
  it("Given January 2027, then it starts on a Friday, and days before today can't be picked", () => {
    const { startsAfter, days, isFirst } = pickMonth("2027-01", "2027-01-02");
    expect([startsAfter, days.length, isFirst]).toEqual([4, 31, true]);
    expect(days[0]).toEqual({ day: "2027-01-01", date: 1, isToday: false, isPast: true });
    expect(days[1]).toEqual({ day: "2027-01-02", date: 2, isToday: true, isPast: false });
  });
  it("Given the last month of a year, then the next one is in the next year, and February has its days", () => {
    expect(addMonths("2026-12", 1)).toBe("2027-01");
    expect(addMonths("2027-01", -1)).toBe("2026-12");
    expect(pickMonth("2028-02", "2027-01-02").days).toHaveLength(29);
    expect(pickMonth("2028-02", "2027-01-02").isFirst).toBe(false);
  });
});
