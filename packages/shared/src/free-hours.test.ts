import { describe, expect, it } from "vitest";
import type { Calendar, CalendarJob } from "./contract/jobs";
import type { TimeOff } from "./contract/team";
import { freeHours } from "./free-hours";

const NY = "America/New_York";
const at = (time: string) => `2027-01-05T${time}:00.000Z`;
const job = (id: string, techId: string, start: string, status = "accepted") =>
  ({ id, techId, start: at(start), minutes: 60, status }) as CalendarJob;
const calendar = {
  techs: [
    { id: "d", name: "Dana Reed" },
    { id: "m", name: "Mike Cole" },
  ],
  jobs: [job("1", "d", "18:30"), job("2", "m", "18:00"), job("3", "m", "20:00", "done")],
} as unknown as Calendar;
const ask = {
  day: "2027-01-05",
  timeZone: NY,
  minutes: 60,
  jobId: "x",
  now: new Date(at("01:00")),
};
const hours = (read: Calendar | undefined, change = {}) =>
  freeHours(read, { ...ask, ...change }).flatMap((part) => part.hours);

describe("freeHours", () => {
  it("has all 24 hours of the day, in three parts", () => {
    const parts = freeHours(calendar, ask);

    expect(parts.map(({ id, hours }) => [id, hours.length])).toEqual([
      ["morning", 12],
      ["afternoon", 6],
      ["evening", 6],
    ]);
    expect(parts[0]?.hours[0]?.at).toBe(at("05:00"));
  });

  it("says who is free for the whole length, without done jobs", () => {
    const said = hours(calendar).slice(12, 16);

    // 12 PM: Dana's job starts at 1:30, Mike's at 1:00. 3 PM: Mike's is done.
    expect(said.map(({ free, isEveryone }) => [free, isEveryone])).toEqual([
      [["Dana", "Mike"], true],
      [[], false],
      [["Mike"], false],
      [["Dana", "Mike"], true],
    ]);
  });

  it("does not count the job that moves", () => {
    expect(hours(calendar, { jobId: "1" })[13]?.free).toEqual(["Dana"]);
  });

  it("starts at the next hour when it is today, and leaves out a part that has passed", () => {
    const parts = freeHours(calendar, { ...ask, now: new Date(at("18:20")) });

    expect(parts.map(({ id }) => id)).toEqual(["afternoon", "evening"]);
    expect(parts[0]?.hours[0]?.at).toBe(at("19:00"));
  });

  it("does not count who is off that day", () => {
    const timeOff = [{ userId: "m", firstDay: "2027-01-04", lastDay: "2027-01-06" }] as TimeOff[];

    expect(hours(calendar, { timeOff })[9]).toMatchObject({ free: ["Dana"], isEveryone: false });
  });

  it("has the hours before the day is read, with nobody said", () => {
    expect(hours(undefined)[0]).toEqual({ at: at("05:00"), free: undefined, isEveryone: false });
  });
});
