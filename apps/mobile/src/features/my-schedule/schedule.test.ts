// Spec: agent-os/specs/2026-12-15-0025-my-schedule
// The app has no component test runner, so these test the feature logic the screen calls.
import type { MySchedule, NotificationSetting, ScheduleJob } from "@jovi/shared";
import { describe, expect, it } from "vitest";
import {
  agendaGroups,
  businessChips,
  hasScheduleRow,
  refreshEvery,
  reminderNote,
  SCHEDULE_REFRESH_MS,
  scheduleRow,
  scheduleState,
  scheduleView,
  statusPill,
  timeLabel,
  todayLine,
} from "./schedule";

const KEY_PRO = "0193b6a0-7c00-7000-8000-00000000000a";
const BOB_LOCKS = "0193b6a0-7c00-7000-8000-00000000000b";

const job = (id: string, parts: Partial<ScheduleJob> = {}): ScheduleJob => ({
  id: `0193b6a0-7c00-7000-8000-0000000000${id}`,
  businessId: KEY_PRO,
  status: "accepted",
  urgent: false,
  jobType: { name: "Car lockout", icon: "car" },
  address: "1 Main St",
  start: "2026-12-15T19:00:00.000Z",
  scheduledAt: "2026-12-15T19:00:00.000Z",
  minutes: 30,
  day: "2026-12-15",
  ...parts,
});

const keyPro = { id: KEY_PRO, name: "Key Pro", timeZone: "America/New_York", today: "2026-12-15" };
const bobLocks = {
  id: BOB_LOCKS,
  name: "Bob Locks",
  timeZone: "America/Chicago",
  today: "2026-12-15",
};

const schedule = (parts: Partial<MySchedule> = {}): MySchedule => ({
  businesses: [keyPro],
  jobs: [],
  ...parts,
});

const reminderSetting = (enabled: boolean): NotificationSetting => ({
  category: "job_reminder",
  audience: "tech",
  enabled,
  locked: false,
});

const short = (ids: { id: string }[]) => ids.map((j) => j.id.slice(-2));

describe("hasScheduleRow", () => {
  it('given someone who works jobs in a business, when Today shows, then a "My schedule" row shows; someone who does not sees no row', () => {
    expect(hasScheduleRow({ [KEY_PRO]: ["job.update_status", "job.accept"] })).toBe(true);
    expect(
      hasScheduleRow({ [KEY_PRO]: ["job.view_all"], [BOB_LOCKS]: ["job.update_status"] }),
    ).toBe(true);
    expect(hasScheduleRow({ [KEY_PRO]: ["job.view_all", "job.assign"] })).toBe(false);
    expect(hasScheduleRow({})).toBe(false);
  });
});

describe("agendaGroups", () => {
  it('given jobs on two days, when My schedule shows, then they group under "Today · <date>", "Tomorrow · <date>" and later dates', () => {
    const jobs = [
      job("c1"),
      job("c2", { day: "2026-12-16", start: "2026-12-16T15:00:00.000Z" }),
      job("c3", { day: "2026-12-18", start: "2026-12-18T15:00:00.000Z" }),
    ];

    const groups = agendaGroups(schedule({ jobs }), null);

    expect(groups.map((g) => g.title)).toEqual([
      "Today · Tue, Dec 15",
      "Tomorrow · Wed, Dec 16",
      "Fri, Dec 18",
    ]);
    expect(groups.map((g) => short(g.jobs))).toEqual([["c1"], ["c2"], ["c3"]]);
  });

  it("given businesses whose today differs, when their jobs fall on one date, then that date is one group, titled against the earliest business today", () => {
    const early = { ...bobLocks, today: "2026-12-16" };
    const jobs = [
      job("c1", { day: "2026-12-16", start: "2026-12-16T15:00:00.000Z" }),
      job("c2", { businessId: BOB_LOCKS, day: "2026-12-16", start: "2026-12-16T16:00:00.000Z" }),
    ];

    const groups = agendaGroups(schedule({ businesses: [keyPro, early], jobs }), null);

    expect(groups.map((g) => g.title)).toEqual(["Tomorrow · Wed, Dec 16"]);
    expect(groups.map((g) => short(g.jobs))).toEqual([["c1", "c2"]]);
  });

  it("given a business chosen, when its jobs group, then titles use that business's today", () => {
    const early = { ...bobLocks, today: "2026-12-16" };
    const jobs = [job("c2", { businessId: BOB_LOCKS, day: "2026-12-16" })];

    const groups = agendaGroups(schedule({ businesses: [keyPro, early], jobs }), BOB_LOCKS);

    expect(groups.map((g) => g.title)).toEqual(["Today · Wed, Dec 16"]);
  });

  it("given a business chosen, when they group, then only that business's jobs show", () => {
    const jobs = [job("c1"), job("c2", { businessId: BOB_LOCKS })];

    const groups = agendaGroups(schedule({ businesses: [keyPro, bobLocks], jobs }), BOB_LOCKS);

    expect(groups.flatMap((g) => short(g.jobs))).toEqual(["c2"]);
  });

  it("given no jobs in the days, when they group, then there are no groups (the empty card shows)", () => {
    expect(agendaGroups(schedule(), null)).toEqual([]);
  });
});

describe("timeLabel", () => {
  it("given a job at 14:00 business time, when it shows, then the time is in the business zone, not the phone's", () => {
    const row = job("c1", { start: "2026-12-15T19:00:00.000Z" });

    expect(timeLabel(row, "America/New_York")).toMatch(/^2:00\sPM$/);
    expect(timeLabel(row, "America/Chicago")).toMatch(/^1:00\sPM$/);
  });
});

describe("statusPill", () => {
  // Spec: agent-os/specs/2026-12-23-1331-one-status-word (B481): the word and the Badge's look.
  it("Given accepted, on the way and arrived jobs, when the tech's schedule shows, then an accepted one says nothing, the others On the way and Arrived", () => {
    const shown = (["accepted", "on_the_way", "arrived"] as const).map(statusPill);

    expect(shown).toEqual([
      null,
      { tone: "info", hollow: true, label: "On the way" },
      { tone: "info", label: "Arrived" },
    ]);
  });
});

// Spec: agent-os/specs/2026-12-27-2300-people-and-my-time
describe("reminderNote", () => {
  const two = schedule({ businesses: [keyPro, bobLocks] });
  const on = (...ids: string[]) =>
    new Map(ids.map((id) => [id, [reminderSetting(true)]] as [string, NotificationSetting[]]));
  const both = [job("c1"), job("c2", { businessId: BOB_LOCKS })];

  it("given accepted jobs with a time and the reminder on, or its settings not read yet, then it says once that one comes 30 minutes before", () => {
    const words = "A reminder comes 30 minutes before each job.";

    expect(reminderNote(two, both, on(KEY_PRO, BOB_LOCKS))).toBe(words);
    expect(reminderNote(two, both, new Map())).toBe(words);
  });

  it("given one business where I turned it off or whose settings are refused, then it names only the other", () => {
    const off = on(KEY_PRO).set(BOB_LOCKS, [reminderSetting(false)]);
    const refused = new Map<string, NotificationSetting[] | null>(on(KEY_PRO)).set(BOB_LOCKS, null);

    const words = "A reminder comes 30 minutes before each job of Key Pro.";
    expect(reminderNote(two, both, off)).toBe(words);
    expect(reminderNote(two, both, refused)).toBe(words);
  });

  it('given only "now" jobs, jobs on the way or there, or a business where I turned it off, then there is no line', () => {
    const off = new Map([[KEY_PRO, [reminderSetting(false)]]]);

    for (const parts of [{ scheduledAt: null }, { status: "on_the_way" }, { status: "arrived" }]) {
      const jobs = [job("c1", parts as Partial<ScheduleJob>)];
      expect(reminderNote(schedule(), jobs, on(KEY_PRO))).toBeNull();
    }
    expect(reminderNote(schedule(), [job("c4")], off)).toBeNull();
  });
});

describe("businessChips", () => {
  it('given two or more businesses, when My schedule shows, then chips "All businesses · N" and one per business show', () => {
    const chips = businessChips(schedule({ businesses: [keyPro, bobLocks] }));

    expect(chips.map((c) => [c.id, c.label])).toEqual([
      [null, "All businesses · 2"],
      [KEY_PRO, "Key Pro"],
      [BOB_LOCKS, "Bob Locks"],
    ]);
  });

  it("given one business, when My schedule shows, then there are no chips", () => {
    expect(businessChips(schedule())).toEqual([]);
  });
});

describe("todayLine", () => {
  const tomorrow = { day: "2026-12-16", start: "2026-12-16T14:00:00.000Z" };
  const line = (jobs: ScheduleJob[], at = "2026-12-15T15:00:00.000Z") =>
    todayLine(schedule({ jobs }), new Date(at)).replace(/\u202f/g, " ");

  it("given jobs today, then it says how many are to do and when the next one starts, never one of tomorrow", () => {
    const early = job("c0", { status: "arrived", start: "2026-12-15T14:00:00.000Z" });

    expect(line([early, job("c1"), job("c2", tomorrow)])).toBe("2 to do today, next at 2:00 PM");
    expect(line([early, job("c2", tomorrow)])).toBe("1 to do today");
    // Its time passed: "next" would send the tech to the past.
    expect(line([job("c1")], "2026-12-15T20:00:00.000Z")).toBe("1 to do today");
  });

  it("given one business picked, then it counts only the jobs of that one, as the list does", () => {
    const both = schedule({ jobs: [job("c1")] });
    const text = (id: string) => todayLine(both, new Date("2026-12-15T15:00:00.000Z"), id);

    expect(text(KEY_PRO).replace(/\u202f/g, " ")).toBe("1 to do today, next at 2:00 PM");
    expect(text(BOB_LOCKS)).toBe("Nothing booked today");
  });

  it("given none today, then it says nothing is booked, not that the day is over", () => {
    expect(line([])).toBe("Nothing booked today");
    expect(line([job("c2", tomorrow)])).toBe("Nothing booked today");
  });
});

describe("scheduleRow", () => {
  it("given a job, then its time leads, over the address without state and zip, and the business only when asked for", () => {
    const row = job("c1", { address: "14 Park Row, Springfield, NJ 07081" });
    const plain = (shows: boolean) => {
      const { title, line, lead } = scheduleRow(schedule(), row, shows);
      return [lead, title, line].map((one) => one.replace(/\u202f/g, " "));
    };

    expect(plain(false)).toEqual(["2:00 PM", "2:00 PM, Car lockout", "14 Park Row, Springfield"]);
    expect(plain(true)[2]).toBe("14 Park Row, Springfield\nKey Pro");
  });
});

describe("scheduleState", () => {
  it("given loading, a failed read, or the phone offline, when My schedule shows, then the loading, retry or offline state shows", () => {
    expect(scheduleState({ isPending: true, hasData: false, offline: false })).toBe("loading");
    expect(scheduleState({ isPending: false, hasData: false, offline: false })).toBe("failed");
    expect(scheduleState({ isPending: false, hasData: false, offline: true })).toBe("offline");
  });

  it("given a schedule read once, when a reload fails, then the last read stays", () => {
    expect(scheduleState({ isPending: false, hasData: true, offline: false })).toBe("ready");
  });

  it("given a schedule read once, when the phone goes offline, then the offline state shows with the last read", () => {
    const state = scheduleState({
      isPending: false,
      hasData: true,
      offline: true,
    });

    expect(state).toBe("offline");
    expect(scheduleView({ state, hasData: true, groups: 2, chips: 0 })).toEqual({
      card: null,
      offlineNote: true,
      chips: false,
      agenda: true,
    });
  });

  it("given a schedule read with no job, when it shows, then it is ready and empty", () => {
    expect(scheduleState({ isPending: false, hasData: true, offline: false })).toBe("ready");
  });
});

describe("scheduleView", () => {
  it("given no read yet, when My schedule shows, then only the state card shows", () => {
    for (const state of ["loading", "offline", "failed"] as const) {
      expect(scheduleView({ state, hasData: false, groups: 0, chips: 0 })).toEqual({
        card: state,
        offlineNote: false,
        chips: false,
        agenda: false,
      });
    }
  });

  it("given chips and a picked business with no jobs, when My schedule shows, then the chips stay above the empty card", () => {
    expect(scheduleView({ state: "ready", hasData: true, groups: 0, chips: 3 })).toEqual({
      card: "empty",
      offlineNote: false,
      chips: true,
      agenda: false,
    });
  });

  it("given jobs and chips, when My schedule shows, then chips and the agenda show", () => {
    expect(scheduleView({ state: "ready", hasData: true, groups: 1, chips: 3 })).toEqual({
      card: null,
      offlineNote: false,
      chips: true,
      agenda: true,
    });
  });
});

describe("refreshEvery", () => {
  it("given My schedule is on screen and the app in front, when 15 s pass, then it reads again; in the background or off screen it stops", () => {
    expect(SCHEDULE_REFRESH_MS).toBe(15_000);
    expect(refreshEvery({ appActive: true, focused: true })).toBe(15_000);
    expect(refreshEvery({ appActive: false, focused: true })).toBe(false);
    expect(refreshEvery({ appActive: true, focused: false })).toBe(false);
  });
});
