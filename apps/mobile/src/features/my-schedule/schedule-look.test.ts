// My schedule in the new look (B949). Spec: agent-os/specs/2026-12-28-1400-servlex-look
import type { JobWork, MySchedule, ScheduleJob } from "@jovi/shared";
import { describe, expect, it } from "vitest";
import { BEFORE, scheduleLook, weekLine } from "./schedule-look";

const KEY_PRO = "0193b6a0-7c00-7000-8000-00000000000a";
const BOB_LOCKS = "0193b6a0-7c00-7000-8000-00000000000b";
const keyPro = { id: KEY_PRO, name: "Key Pro", timeZone: "America/New_York", today: "2026-12-15" };
const bobLocks = { ...keyPro, id: BOB_LOCKS, name: "Bob Locks" };

/** `time` in New York, UTC-5 in December. */
const job = (id: string, time: string, parts: Partial<ScheduleJob> = {}): ScheduleJob => {
  const day = parts.day ?? "2026-12-15";
  const start = new Date(`${day}T${time}:00-05:00`).toISOString();
  return {
    id,
    businessId: KEY_PRO,
    status: "accepted",
    urgent: false,
    jobType: { name: "Rekey", icon: "car" },
    address: "1 Main St, Dallas, TX",
    start,
    scheduledAt: start,
    minutes: 60,
    day,
    ...parts,
  };
};

type Given = Partial<Parameters<typeof scheduleLook>[0]> & { jobs?: ScheduleJob[] };
const look = ({ jobs = [], ...of }: Given) =>
  scheduleLook({
    schedule: { businesses: [keyPro], jobs },
    businessId: null,
    earlier: [],
    works: new Map(),
    picked: null,
    now: new Date("2026-12-15T13:00:00.000Z"),
    ...of,
  });
const said = (of: Given) =>
  look(of).groups.map(({ title, rows }) => [
    title,
    ...rows.map((row) => (row.kind === "gap" ? row.text : row.id)),
  ]);

describe("the seven days", () => {
  it("Given jobs today and on Friday, then seven days from today, with a dot and its count read aloud", () => {
    const { days } = look({
      jobs: [job("a", "09:00"), job("b", "09:00", { day: "2026-12-18" })],
    });
    expect(days.map(({ weekday, date, dot }) => `${weekday} ${date} ${dot ?? ""}`.trim())).toEqual([
      "Tue 15 accepted",
      "Wed 16",
      "Thu 17",
      "Fri 18 accepted",
      "Sat 19",
      "Sun 20",
      "Mon 21",
    ]);
    expect(days[0]).toMatchObject({
      label: "Tuesday, December 15, Today, 1 job",
      isShown: true,
      isToday: true,
    });
  });

  it("Given a day with no jobs is pressed, then it is the shown one and says so in its place", () => {
    const of = { jobs: [job("b", "09:00", { day: "2026-12-18" })], picked: "2026-12-17" };
    expect(
      look(of)
        .days.filter(({ isShown }) => isShown)
        .map(({ date }) => date),
    ).toEqual(["17"]);
    expect(look(of).days[2]?.label).toBe("Thursday, December 17, Nothing booked");
    expect(look(of).groups[0]?.end).toBeUndefined();
    expect(said(of)).toEqual([
      ["Thursday", "Nothing booked"],
      ["Friday", "b"],
    ]);
  });
});

describe("the days' jobs", () => {
  it("Given jobs on three days, then Today, Tomorrow and the weekday, each with its count", () => {
    const { groups } = look({
      jobs: [
        job("b", "11:00", { day: "2026-12-16" }),
        job("a", "09:00"),
        job("c", "09:00", { day: "2026-12-18" }),
      ],
    });
    expect(groups.map(({ title, end, color }) => [title, end, color])).toEqual([
      ["Today", "1 job", "accepted"],
      ["Tomorrow", "1 job", "accepted"],
      ["Friday", "1 job", "accepted"],
    ]);
  });

  it("Given a job, then its place, its work and customer, its time and step", () => {
    const one = job("a", "09:30", { status: "on_the_way" });
    const works = new Map([["a", { customer: { name: "Ivan Petrov" } } as unknown as JobWork]]);
    expect(look({ jobs: [one], works }).groups[0]?.rows[0]).toMatchObject({
      title: "1 Main St, Dallas",
      line: "Rekey, Ivan Petrov",
      end: { top: "9:30 AM", under: "On the way", underColor: "onTheWay" },
    });
  });

  it("Given no address, then the work is the title and isn't said twice", () => {
    const [row] = look({ jobs: [job("a", "09:30", { address: undefined })] }).groups[0]?.rows ?? [];
    expect(row).toMatchObject({ title: "Rekey", line: "" });
  });

  it("Given two businesses, then a row names its own, until one is picked", () => {
    const schedule: MySchedule = {
      businesses: [keyPro, bobLocks],
      jobs: [job("a", "09:00"), job("b", "10:00", { businessId: BOB_LOCKS })],
    };
    const lines = (businessId: string | null) =>
      look({ schedule, businessId }).groups[0]?.rows.map((row) => "line" in row && row.line);
    expect(lines(null)).toEqual(["Rekey, Key Pro", "Rekey, Bob Locks"]);
    expect(lines(BOB_LOCKS)).toEqual(["Rekey"]);
  });
});

describe("free time between two jobs", () => {
  it("Given a break, then a row says from when to when", () => {
    expect(said({ jobs: [job("a", "11:30"), job("b", "14:15")] })).toEqual([
      ["Today", "a", "Free from 12:30 PM to 2:15 PM", "b"],
    ]);
  });

  it("Given less than half an hour, then nothing", () => {
    expect(said({ jobs: [job("a", "11:30"), job("b", "12:45")] })).toEqual([["Today", "a", "b"]]);
  });

  it("Given a long job goes over the next one, then free only after the long one", () => {
    const jobs = [job("a", "09:00", { minutes: 240 }), job("b", "10:00"), job("c", "15:00")];
    expect(said({ jobs })).toEqual([["Today", "a", "b", "Free from 1:00 PM to 3:00 PM", "c"]]);
  });

  it("Given the break is half over, then from now; given it is over, then nothing", () => {
    const jobs = [job("a", "09:00"), job("b", "14:00")];
    const at = (time: string) => said({ jobs, now: new Date(`2026-12-15T${time}:00-05:00`) })[0];
    expect(at("12:00")).toEqual(["Today", "a", "Free from 12:00 PM to 2:00 PM", "b"]);
    expect(at("14:30")).toEqual(["Today", "a", "b"]);
  });
});

describe("still open from before", () => {
  it("Given a job of an earlier day, then it is first, in red, with its weekday", () => {
    const old = job("x", "09:00", { day: "2026-12-14", status: "arrived" });
    const [before, today] = look({ jobs: [job("a", "09:00")], earlier: [old] }).groups;
    expect(before).toMatchObject({ id: BEFORE, title: "Still open from before", color: "late" });
    expect(before?.rows[0]).toMatchObject({ end: { top: "Monday", under: "Arrived" } });
    expect(today?.title).toBe("Today");
  });
});

it("Given jobs of two businesses, then the line under the title counts the shown ones", () => {
  const schedule: MySchedule = {
    businesses: [keyPro, bobLocks],
    jobs: [job("a", "09:00"), job("b", "10:00", { businessId: BOB_LOCKS })],
  };
  expect(weekLine(schedule, null)).toBe("2 jobs this week");
  expect(weekLine(schedule, BOB_LOCKS)).toBe("1 job this week");
});
