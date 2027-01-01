// Spec: agent-os/specs/2026-12-28-1400-servlex-look (New job on the web, B908)
import { describe, expect, it } from "vitest";
import type { CalendarJob } from "../contract/jobs";
import { firstFreeMinute, freeSpans, freeToday, type PersonDay } from "./index";

const DAY = "2026-12-22";
/** A minute of the day in Chicago. */
const at = (hour: number, minute = 0) => hour * 60 + minute;
const utc = (hour: number, minute = 0) => new Date(Date.UTC(2026, 11, 22, hour + 6, minute));

const job = (hour: number, minute: number, minutes: number, parts: Partial<CalendarJob> = {}) =>
  ({
    id: `${hour}:${minute}`,
    status: "accepted",
    start: utc(hour, minute).toISOString(),
    minutes,
    ...parts,
  }) as CalendarJob;
const person = (jobs: CalendarJob[], now = utc(12, 10), day = DAY): PersonDay => ({
  jobs,
  day,
  timeZone: "America/Chicago",
  now,
});

describe("firstFreeMinute", () => {
  it("Given no job in the way, then it is the time asked for", () => {
    expect(firstFreeMinute(person([]), at(12, 10), 30)).toBe(at(12, 10));
    expect(firstFreeMinute(person([job(13, 0, 60)]), at(12, 10), 50)).toBe(at(12, 10));
  });

  it("Given a gap too short for the job, then it is after the next one, on the quarter hour", () => {
    const jobs = [job(13, 0, 70), job(11, 30, 60)];

    expect(firstFreeMinute(person(jobs), at(12, 10), 30)).toBe(at(12, 30));
    expect(firstFreeMinute(person(jobs), at(12, 10), 45)).toBe(at(14, 15));
  });

  it("Given done and canceled jobs, then they are not in the way", () => {
    const jobs = [
      job(12, 0, 60, { status: "canceled" }),
      job(12, 30, 60, { status: "done", start: utc(13, 0).toISOString() }),
    ];

    expect(firstFreeMinute(person(jobs), at(12, 10), 30)).toBe(at(12, 10));
  });

  it("Given they are still at a job that should be over, then they are not free now", () => {
    const jobs = [job(10, 0, 60, { status: "arrived" })];

    expect(firstFreeMinute(person(jobs), at(12, 10), 30)).toBe(at(12, 15));
    expect(firstFreeMinute(person([job(10, 0, 60)]), at(12, 10), 30)).toBe(at(12, 10));
  });

  it("Given two at the same time, then both must be over", () => {
    expect(firstFreeMinute(person([job(12, 0, 180), job(12, 30, 30)]), at(12, 10), 30)).toBe(
      at(15),
    );
  });

  it("Given a job that began some seconds after the minute, then they are free a quarter later, as the API says", () => {
    const began = job(12, 0, 60, { start: new Date(utc(12, 0).getTime() + 40_000).toISOString() });
    expect(firstFreeMinute(person([began]), at(12, 10), 30)).toBe(at(13, 15));
  });

  it("Given it is late, then a job may end after midnight; busy until midnight, then none", () => {
    expect(firstFreeMinute(person([job(22, 0, 130)]), at(21, 45), 30)).toBeNull();
    expect(firstFreeMinute(person([job(22, 0, 100)]), at(21, 45), 30)).toBe(at(23, 45));
    expect(firstFreeMinute(person([]), at(23, 30), 30)).toBe(at(23, 30));
  });
});

describe("freeSpans", () => {
  it("Given the day of picture 15, then the free hours still ahead", () => {
    const jobs = [job(11, 30, 60, { status: "arrived" }), job(13, 0, 75), job(14, 45, 60)];

    expect(freeSpans(person(jobs), at(8), at(18))).toEqual([
      { startMinute: at(12, 30), minutes: 30 },
      { startMinute: at(14, 15), minutes: 30 },
      { startMinute: at(15, 45), minutes: 135 },
    ]);
  });

  it("Given no jobs, then from the next quarter hour today, and all of another day", () => {
    expect(freeSpans(person([]), at(8), at(18))).toEqual([
      { startMinute: at(12, 15), minutes: 345 },
    ]);
    expect(freeSpans(person([], utc(12, 10), "2026-12-23"), at(8), at(18))).toEqual([
      { startMinute: at(8), minutes: 600 },
    ]);
  });

  it("Given less than half an hour, a day that is over, or a job past the end, then nothing there", () => {
    expect(freeSpans(person([job(12, 40, 400)]), at(8), at(18))).toEqual([]);
    expect(freeSpans(person([], utc(17, 50)), at(8), at(18))).toEqual([]);
    expect(freeSpans(person([job(19, 0, 60)]), at(8), at(18))).toEqual([
      { startMinute: at(12, 15), minutes: 345 },
    ]);
  });
});

describe("freeToday", () => {
  it("Given no job now, then free now; on a job, from its end; another day, not known", () => {
    expect(freeToday(person([job(15, 0, 60)]))).toEqual({ isNow: true, minute: at(12, 10) });
    expect(freeToday(person([job(12, 0, 60, { status: "arrived" })]))).toEqual({
      isNow: false,
      minute: at(13),
    });
    expect(freeToday(person([], utc(12, 10), "2026-12-23"))).toBeNull();
  });
});
