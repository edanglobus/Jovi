// Spec: agent-os/specs/2026-12-28-1400-servlex-look (Today, the tech, B900): the blue card, the three numbers
// and the day's jobs in words. Now is 9:41 AM, Tuesday Dec 22 2026 in Chicago.
import type { JobWork, ScheduleJob } from "@jovi/shared";
import { describe, expect, it } from "vitest";
import {
  A,
  at,
  B,
  jobId,
  NOW,
  savedClose,
  schedule,
  scheduled,
  tech,
  workOf,
} from "../../../test/today.fake";
import type { SavedAction } from "./close-outbox";
import { quietTech, techDay } from "./tech-day";

const closed = (end: string, cents: number, clock: string) => ({
  jobId: jobId(end),
  jobTypeName: "Car lockout",
  closedAt: at(clock),
  earningsCents: cents,
  timeZone: "America/Chicago",
});
const made = (...jobs: ReturnType<typeof closed>[]) => ({
  earningsCents: jobs.reduce((sum, job) => sum + job.earningsCents, 0),
  jobs,
});
const none = made();
const one = made(closed("e1", 3325, "08:50"));

interface Given {
  jobs?: ScheduleJob[];
  earlier?: ScheduleJob[] | undefined;
  works?: [string, JobWork | null][];
  earned?: ReturnType<typeof made> | null | undefined;
  now?: Date;
  businesses?: typeof tech;
  waiting?: Set<string>;
  saved?: SavedAction[];
}
function day(given: Given = {}) {
  const { jobs = [], works = [], now = NOW, businesses = tech } = given;
  return techDay(
    {
      now,
      schedule: schedule(jobs),
      earlier: "earlier" in given ? given.earlier : [],
      saved: given.saved ?? [],
      works: new Map(works),
      businesses,
    },
    {
      earned: "earned" in given ? given.earned : none,
      name: "Mike",
      waiting: given.waiting ?? new Set(),
    },
  );
}
const groups = (given: Given) =>
  day(given).groups.map(({ title, rows }) => [title, ...rows.map((row) => row.title)]);

describe("the blue card", () => {
  const lucy = scheduled("c1", "09:30", {
    status: "arrived",
    address: "14 Park Row, Springfield, NJ 07081",
    jobType: { name: "Rekey", icon: "key" },
  });

  it("Given a job they are at, then it says whose, and Open leads to it", () => {
    const { card } = day({ jobs: [lucy], works: [[lucy.id, workOf(lucy, "Lucy Hale")]] });
    expect(card).toMatchObject({
      title: "You're at Lucy Hale's",
      line: "Rekey, 14 Park Row",
      action: { label: "Open", spoken: "Open Lucy Hale" },
    });
    expect(card?.action?.press).toHaveProperty("href");
  });

  it("Given a job with no customer name, or one they drive to, then the place", () => {
    expect(day({ jobs: [lucy] }).card?.title).toBe("You're at 14 Park Row");
    const drive = { ...lucy, status: "on_the_way" as const };
    const works: Given["works"] = [[lucy.id, workOf(lucy, "Lucy Hale")]];
    expect(day({ jobs: [drive], works }).card?.title).toBe("You're on the way to Lucy Hale");
  });

  it("Given a morning with nothing done and time to go, then good morning and the day", () => {
    const jobs = [scheduled("c1", "11:00"), scheduled("c2", "14:15")];
    expect(day({ jobs }).card).toMatchObject({
      title: "Good morning, Mike",
      line: "2 jobs today, the first at 11:00 AM",
    });
  });

  it("Given the next job is near, or something is done, then the next job", () => {
    const near = [scheduled("c1", "10:15")];
    expect(day({ jobs: near }).card?.title).toBe("Your job is at 10:15 AM");
    const jobs = [scheduled("c1", "14:15")];
    expect(day({ jobs, earned: one }).card?.title).toBe("Your job is at 2:15 PM");
  });

  it("Given 15 minutes after its start and still not on the way, then they are late", () => {
    const jobs = [scheduled("c1", "09:21")];
    expect(day({ jobs }).card?.title).toBe("You're 20 min late");
    expect(day({ jobs: [scheduled("c1", "09:35")] }).card?.title).toBe("Your job is at 9:35 AM");
  });

  it("Given a job for now, then no time is made up", () => {
    const jobs = [scheduled("c1", "09:35", { scheduledAt: null })];
    expect(day({ jobs }).card?.title).toBe("Your job is waiting for you");
  });

  it("Given everything is done, then how many and what they made", () => {
    const { card, isQuiet } = day({
      earned: made(closed("e1", 3325, "08:50"), closed("e2", 5600, "09:20")),
    });
    expect(card).toMatchObject({ title: "No jobs ahead", line: "2 jobs done, you made $89.25" });
    expect(card?.action).toBeUndefined();
    expect(isQuiet).toBe(true);
  });

  it("Given no jobs at all, then it says so; while pay is not known, it never counts jobs", () => {
    expect(day().card?.title).toBe("No jobs today");
    expect(day({ earned: undefined }).card).toBeNull();
    expect(day({ earned: null }).card?.title).toBe("Nothing needs you now");
  });

  it("Given a job left open from an earlier day, then the day is not quiet and it leads there", () => {
    const old = scheduled("c1", "15:00", { day: "2026-12-21" });
    const { card, isQuiet } = day({ earlier: [old] });
    expect(isQuiet).toBe(false);
    expect(card?.title).toBe("1 job not closed");
    expect(card?.action?.press).toHaveProperty("href");
  });
});

describe("nothing left today (B958)", () => {
  const rest = (given: Given, isTaking = true) => quietTech(day(given).rest, isTaking);
  const omar = scheduled("c3", "08:30", {
    day: "2026-12-23",
    address: "31 Colfax Rd, Springfield",
  });

  it("Given a job tomorrow, then when and where it is, and that one can come before; not when they take no jobs", () => {
    expect(rest({ jobs: [omar], earned: one })).toEqual({
      title: "Tomorrow, 8:30 AM",
      line: "31 Colfax Rd. We tell you if a job comes in before.",
    });
    expect(rest({ jobs: [omar] }, false).line).toBe("31 Colfax Rd");
  });

  it("Given nothing tomorrow, then new ones can come in, after a day of work or an empty one; or how to take jobs again", () => {
    expect(rest({ earned: one }).title).toBe("New ones can still come in");
    expect(rest({}).title).toBe("Ready for the next call");
    expect(rest({}, false).title).toBe("Not taking jobs");
  });

  it("Given a close that waits for a connection and no other job, then the card says whose job is closed", () => {
    const ruth = scheduled("c1", "09:30", {
      status: "arrived",
      address: "27 Pine Way, Springfield",
    });
    const saved = [savedClose(ruth)];
    const works: Given["works"] = [[ruth.id, workOf(ruth, "Ruth Adler")]];

    expect(day({ jobs: [ruth], saved, works }).card?.title).toBe("Ruth Adler's job is closed");
    expect(day({ jobs: [ruth], saved }).card?.title).toBe("27 Pine Way is closed");
    const more = [ruth, scheduled("c2", "10:15")];
    expect(day({ jobs: more, saved }).card?.title).toBe("Your job is at 10:15 AM");
  });
});

describe("the three numbers", () => {
  it("Given a job done and one under way, then done of all, what they made, and when they are free", () => {
    const jobs = [scheduled("c1", "09:30", { status: "arrived" })];
    const { numbers, progress } = day({ jobs, earned: one });
    expect(numbers).toEqual([
      { label: "Jobs done", value: "1 of 2" },
      { label: "You made", value: "$33.25" },
      { label: "Free from", value: "10:30 AM" },
    ]);
    expect(progress).toEqual({ done: 1, all: 2, label: "1 of 2 jobs done" });
  });

  it("Given a quiet day, or nothing at all, then no numbers: the blue card says it", () => {
    expect(day({ earned: one }).numbers).toEqual([]);
    expect(day().numbers).toEqual([]);
  });

  it("Given pay is not known, then only the jobs still to do count", () => {
    const { numbers } = day({ jobs: [scheduled("c1", "14:00")], earned: null });
    expect(numbers.map(({ label }) => label)).toEqual(["Free from"]);
  });

  it("Given a job that runs past its time, then no time that is gone", () => {
    const jobs = [scheduled("c1", "08:00", { status: "arrived" })];
    expect(day({ jobs, earned: one }).numbers.map(({ label }) => label)).not.toContain("Free from");
  });
});

describe("the day's jobs", () => {
  it("Given jobs today, tomorrow and later, then each once under its day, done ones between", () => {
    const jobs = [
      scheduled("c1", "09:30", { status: "arrived", address: "14 Park Row" }),
      scheduled("c2", "14:15", { address: "18 Linden Ave" }),
      scheduled("c3", "08:30", { day: "2026-12-23", address: "31 Colfax Rd" }),
      scheduled("c4", "08:30", { day: "2026-12-25", address: "5 Lake Dr" }),
    ];
    expect(groups({ jobs, earned: one })).toEqual([
      ["Later today", "18 Linden Ave"],
      ["Done today", "Car lockout"],
      ["Tomorrow", "31 Colfax Rd"],
      ["Coming up", "5 Lake Dr"],
    ]);
  });

  it("Given a row, then its customer, time and step, and a swipe calls, leads there and starts it now", () => {
    const job = scheduled("c2", "14:15", { address: "18 Linden Ave" });
    const [group] = day({ jobs: [job], works: [[job.id, workOf(job, "Nina Patel")]] }).groups;
    const [row] = group?.rows ?? [];
    expect(row).toMatchObject({
      title: "18 Linden Ave",
      line: "Lockout, Nina Patel",
      end: { top: "2:15 PM", under: "Accepted", underColor: "accepted" },
    });
    expect(row?.swipe.map(({ id }) => id)).toEqual(["call", "directions", "now"]);
  });

  it("Given a swipe the other way, then On my way today, Do it now on a later day, never both ways", () => {
    const today = scheduled("c2", "14:15");
    const tomorrow = scheduled("c3", "08:30", { day: "2026-12-23" });
    const rows = (given: Given) => day(given).groups.map((group) => group.rows[0]);
    const [first, second] = rows({ jobs: [today, tomorrow] });
    expect(first?.forward).toMatchObject({
      label: "On my way",
      press: { move: { jobId: today.id, to: "on_the_way", address: today.address } },
    });
    expect(second?.forward).toMatchObject({ label: "Do it now", press: { startNow: {} } });
    expect(second?.swipe.map(({ id }) => id)).toEqual(["directions"]);
    const waits = rows({ jobs: [today], waiting: new Set([today.id]) });
    expect(waits[0]?.forward).toBeNull();
    expect(waits[0]?.swipe.map(({ id }) => id)).toEqual(["directions"]);
  });

  it("Given two jobs under way, then the older one is not lost", () => {
    const jobs = [
      scheduled("c1", "08:00", { status: "arrived", address: "1 First St" }),
      scheduled("c2", "09:30", { status: "on_the_way", address: "2 Second St" }),
    ];
    const [group] = day({ jobs }).groups;
    expect(group?.rows).toMatchObject([{ title: "1 First St", end: { under: "Arrived" } }]);
  });

  it("Given done jobs, then the time they were closed, the money, and the sum, short when the card has it", () => {
    const [group] = day({
      earned: one,
      jobs: [scheduled("c1", "09:30", { status: "arrived" })],
    }).groups;
    expect(group).toMatchObject({
      end: "You made $33.25",
      rows: [{ line: "8:50 AM", end: { top: "$33.25" }, press: null }],
    });
    expect(day({ earned: one }).groups[0]?.end).toBe("$33.25");
  });

  it("Given a job that is not theirs any more, or of a business with a board, then it is not here", () => {
    const gone = scheduled("c2", "14:15");
    const boards = scheduled("c3", "15:00", { businessId: B });
    const businesses = { ...tech, [B]: [...(tech[A] ?? []), "job.view_all"] } as typeof tech;
    expect(groups({ jobs: [gone, boards], works: [[gone.id, null]], businesses })).toEqual([]);
  });
});
