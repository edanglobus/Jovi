// Spec: agent-os/specs/2026-12-28-1400-servlex-look (24 hours)
import { describe, expect, it } from "vitest";
import type { CalendarJob } from "../contract/jobs";
import { dayOpensAt, GRID_HOURS } from "./day-grid";

const job = (start: string) =>
  ({ status: "accepted", start, minutes: 60, plannedStart: undefined }) as unknown as CalendarJob;
const day = (jobs: CalendarJob[] = []) => ({
  from: "2026-12-11",
  timeZone: "America/Chicago",
  jobs,
});
/** 6 PM the day before in Chicago. */
const DAY_BEFORE = new Date("2026-12-11T00:00:00.000Z");

describe("the hours of a day", () => {
  it("Given any day, then its hours run from midnight to midnight", () => {
    expect(GRID_HOURS).toEqual({ from: 0, to: 24 });
  });

  it("Given today, then it opens two hours before the hour it is now, and never before midnight", () => {
    expect(dayOpensAt(day(), new Date("2026-12-12T03:10:00.000Z"))).toBe(19);
    expect(dayOpensAt(day(), new Date("2026-12-11T07:10:00.000Z"))).toBe(0);
  });

  it("Given another day, then it opens at the hour of its first job; with no jobs at 8 AM", () => {
    const jobs = [job("2026-12-11T20:00:00.000Z"), job("2026-12-11T12:30:00.000Z")];
    expect(dayOpensAt(day(jobs), DAY_BEFORE)).toBe(6);
    expect(dayOpensAt(day(), DAY_BEFORE)).toBe(8);
  });
});
