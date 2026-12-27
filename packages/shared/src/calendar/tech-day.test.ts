// Spec: agent-os/specs/2026-12-27-1930-calendar-and-jobs (E: the techs' hours)
import { describe, expect, it } from "vitest";
import type { Calendar, CalendarJob } from "../contract/jobs";
import { freeHourFrom, shortNames, techDay } from "./index";

const CHICAGO = "America/Chicago";
const DAY = "2026-12-22";
/** 1:00 PM in Chicago. */
const NOW = new Date("2026-12-22T19:00:00.000Z");
/** An hour of the day in Chicago. */
const at = (hour: number, minute = 0) =>
  new Date(Date.UTC(2026, 11, 22, hour + 6, minute)).toISOString();

const job = (id: string, parts: Partial<CalendarJob> = {}): CalendarJob => ({
  id,
  status: "accepted",
  urgent: false,
  techId: "dani",
  jobType: { name: "Rekey", icon: "key" },
  address: "1 Main St",
  start: at(14),
  minutes: 60,
  quotedPriceCents: null,
  offeredTo: 0,
  customerName: null,
  lateSince: null,
  techPhone: null,
  ...parts,
});
const calendar = (jobs: CalendarJob[], parts: Partial<Calendar> = {}): Calendar => ({
  timeZone: CHICAGO,
  from: DAY,
  days: 7,
  techs: [
    { id: "dani", name: "Dani Reyes" },
    { id: "mike", name: "Mike Tan" },
  ],
  jobs,
  ...parts,
});

describe("techDay", () => {
  it("Given a day, then it runs 8 AM to 6 PM, each job is a bar at its time, and a tech with none has an empty line", () => {
    const day = techDay(calendar([job("a", { start: at(13), minutes: 120 })]), DAY, NOW);

    expect(day?.hours.map(({ hour }) => hour)).toEqual([8, 10, 12, 14, 16]);
    expect(day?.now).toBe(50);
    expect(day?.lines).toEqual([
      {
        techId: "dani",
        jobs: 1,
        bars: [{ id: "a", look: "open", start: 50, width: 20, lane: 0, of: 1 }],
      },
      { techId: "mike", jobs: 0, bars: [] },
    ]);
  });

  it("Given jobs that need a tech, then they are the first line; a canceled one is on no line", () => {
    const jobs = [
      job("open", { techId: null, status: "new" }),
      job("off", { status: "canceled" }),
      job("here", { status: "arrived" }),
      job("ended", { status: "done", techId: "mike" }),
    ];

    const lines = techDay(calendar(jobs), DAY, NOW)?.lines ?? [];

    expect(lines.map((line) => [line.techId, line.bars.map((bar) => bar.look)])).toEqual([
      [null, ["needs_tech"]],
      ["dani", ["active"]],
      ["mike", ["done"]],
    ]);
  });

  it("Given a night job, then the hours reach it and stop at midnight, with no more than six words", () => {
    const day = techDay(calendar([job("a", { start: at(23), minutes: 180 })]), DAY, NOW);
    const [bar] = day?.lines[0]?.bars ?? [];

    expect(day?.hours.length).toBeLessThanOrEqual(6);
    expect((bar?.start ?? 0) + (bar?.width ?? 0)).toBe(100);
  });

  it("Given two jobs at once, then they share the line's height", () => {
    const day = techDay(calendar([job("a"), job("b", { start: at(14, 30) })]), DAY, NOW);

    expect(day?.lines[0]?.bars.map(({ lane, of }) => [lane, of])).toEqual([
      [0, 2],
      [1, 2],
    ]);
  });

  it("Given another day, then there is no time now", () => {
    const next = job("a", { start: "2026-12-23T20:00:00.000Z" });

    expect(techDay(calendar([next]), "2026-12-23", NOW)?.now).toBeNull();
  });

  it("Given nothing to compare, then there is none: no job, only a canceled one, or one person alone", () => {
    const alone = [{ id: "dani", name: "Dani" }];

    expect(techDay(calendar([]), DAY, NOW)).toBeNull();
    expect(techDay(calendar([job("a", { status: "canceled" })]), DAY, NOW)).toBeNull();
    expect(techDay(calendar([job("a")], { techs: alone }), DAY, NOW)).toBeNull();
    const open = [job("a"), job("b", { techId: null, status: "new" })];
    expect(techDay(calendar(open, { techs: alone }), DAY, NOW)?.lines).toHaveLength(2);
  });
});

describe("shortNames", () => {
  it("Given two with one first name, then the first letter of the last name tells them apart", () => {
    const people = [
      { id: "1", name: "Mike Reyes" },
      { id: "2", name: "Mike Tan" },
      { id: "3", name: "Mike" },
      { id: "4", name: "Dana Brooks" },
      { id: "5", name: "" },
    ];

    expect([...shortNames(people).values()]).toEqual(["Mike R.", "Mike T.", "Mike", "Dana", ""]);
  });
});

describe("shortNames of two who look the same", () => {
  it("Given one first name and one letter too, then the whole names: money must not go to the wrong one", () => {
    const people = [
      { id: "1", name: "Dani Lopez" },
      { id: "2", name: "Dani Levi" },
      { id: "3", name: "Dani Cohen" },
    ];

    expect([...shortNames(people).values()]).toEqual(["Dani Lopez", "Dani Levi", "Dani C."]);
  });
});

describe("freeHourFrom", () => {
  it("Given jobs in the way, then it is the first whole hour with none; finished ones are not in the way", () => {
    const jobs = [job("a", { start: at(14), minutes: 90 }), job("b", { start: at(16, 30) })];

    expect(freeHourFrom(14, jobs, DAY, CHICAGO)).toBe(18);
    expect(freeHourFrom(13, jobs, DAY, CHICAGO)).toBe(13);
    expect(freeHourFrom(14, [job("a", { status: "done" })], DAY, CHICAGO)).toBe(14);
  });

  it("Given no free hour left, then none", () => {
    expect(freeHourFrom(24, [], DAY, CHICAGO)).toBeNull();
    expect(freeHourFrom(22, [job("a", { start: at(22), minutes: 120 })], DAY, CHICAGO)).toBeNull();
  });
});
