// Spec: agent-os/specs/2027-01-02-0945-new-job-and-who-goes (B1035): each one's day as a line.
import type { Calendar } from "@jovi/shared";
import { describe, expect, it } from "vitest";
import { BO, CHICAGO, DANI, MIKE, NOW } from "./fake-new-job";
import { busyUntil, busyWords, teamDay, teamHours } from "./team-lines";

/** NOW is 9:07 AM in Chicago. */
const job = { start: NOW.toISOString(), minutes: 60, isNow: true };
const calendar = {
  timeZone: CHICAGO,
  jobs: [
    // 8:00 to 9:30, and 9:30 to 11:00 right after it.
    {
      id: "a",
      techId: MIKE,
      start: "2026-12-15T14:00:00.000Z",
      minutes: 90,
      status: "arrived",
    },
    { id: "b", techId: MIKE, start: "2026-12-15T15:30:00.000Z", minutes: 90, status: "accepted" },
    // Done early, so it is not in the way.
    { id: "c", techId: DANI, start: "2026-12-15T14:00:00.000Z", minutes: 180, status: "done" },
    // 9:00 PM: outside the hours that show.
    { id: "d", techId: DANI, start: "2026-12-16T03:00:00.000Z", minutes: 60, status: "accepted" },
  ],
} as unknown as Calendar;

it("Given two jobs in a row, then busy until the end of the second; a done one or none is not busy", () => {
  expect(busyUntil(MIKE, calendar, job)).toBe("2026-12-15T17:00:00.000Z");
  expect([busyUntil(DANI, calendar, job), busyUntil(BO, calendar, job)]).toEqual([null, null]);
  expect(busyWords("2026-12-15T17:00:00.000Z", CHICAGO)).toBe("Busy until 11:00");
  expect(busyWords(null, CHICAGO)).toBe("Busy");
});

it("Given a job that ends before this one starts, then they are not busy by then", () => {
  const later = { start: "2026-12-15T18:00:00.000Z", minutes: 60, isNow: false };
  expect(busyUntil(MIKE, calendar, later)).toBeNull();
});

describe("the line", () => {
  it("Given the day, then ten hours show with this job in the middle, and what is outside them doesn't", () => {
    const mike = teamDay(MIKE, calendar, { job, now: NOW });
    const dani = teamDay(DANI, calendar, { job, now: NOW });
    // From 4 AM: 8:00 is 4 hours in.
    expect(
      mike.parts.map(({ id, start, width }) => [id, Math.round(start), Math.round(width)]),
    ).toEqual([
      ["a", 40, 15],
      ["b", 55, 15],
    ]);
    expect(dani.parts.map(({ id }) => id)).toEqual(["c"]);
    expect(Math.round(mike.job.start)).toBe(51);
  });

  it("Given a job late in the day, then the line ends at midnight and the job stays inside it", () => {
    // 11:30 PM.
    const late = { start: "2026-12-16T05:30:00.000Z", minutes: 90, isNow: false };
    const { start, width } = teamDay(BO, calendar, { job: late, now: NOW }).job;
    expect([start, width]).toEqual([95, 5]);
  });

  it("Given now and this job's time, then a mark of now stands only when they are not the same", () => {
    const later = { start: "2026-12-15T18:00:00.000Z", minutes: 60, isNow: false };
    const tomorrow = { ...later, start: "2026-12-16T18:00:00.000Z" };
    const marks = [job, later, tomorrow].map(
      (one) => teamDay(BO, calendar, { job: one, now: NOW }).now !== null,
    );
    expect(marks).toEqual([false, true, false]);
  });

  it("Given the hours under it, then the job's own is said and none stands too near it", () => {
    const words = (one: typeof job) => teamHours(one, CHICAGO).map(({ text }) => text);
    expect(words(job)).toEqual(["4 AM", "12 PM", "Now"]);
    expect(words({ ...job, start: "2026-12-15T23:15:00.000Z", isNow: false })).toEqual([
      "12 PM",
      "8 PM",
      "5:15 PM",
    ]);
  });
});
