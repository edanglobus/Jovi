// Spec: agent-os/specs/2026-12-15-0025-my-schedule
// The app has no component test runner, so these test the feature logic the screen calls.
import type { MySchedule, NotificationSetting, ScheduleJob } from "@jovi/shared";
import { describe, expect, it } from "vitest";
import {
  agendaGroups,
  businessChips,
  hasScheduleRow,
  refreshEvery,
  reminderLine,
  SCHEDULE_REFRESH_MS,
  scheduleState,
  scheduleView,
  statusPill,
  subtitle,
  timeLabel,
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
  it("Given accepted, on the way and arrived jobs, when the tech's schedule shows, then they say Accepted, On the way and Arrived", () => {
    const shown = (["accepted", "on_the_way", "arrived"] as const).map(statusPill);

    expect(shown).toEqual([
      { tone: "neutral", label: "Accepted" },
      { tone: "info", hollow: true, label: "On the way" },
      { tone: "info", label: "Arrived" },
    ]);
  });
});

describe("reminderLine", () => {
  const settings = new Map<string, NotificationSetting[]>([[KEY_PRO, [reminderSetting(true)]]]);

  it('given an accepted job with a scheduled time, when it shows, then "Reminder at <30 min before>" shows in the business zone', () => {
    expect(reminderLine(job("c1"), "America/New_York", settings)).toMatch(/^Reminder at 1:30\sPM$/);
  });

  it('given a "now" job, an on the way job, or a business where I turned job_reminder off, when it shows, then no reminder shows', () => {
    const off = new Map([[KEY_PRO, [reminderSetting(false)]]]);

    expect(reminderLine(job("c1", { scheduledAt: null }), "America/New_York", settings)).toBeNull();
    expect(
      reminderLine(job("c2", { status: "on_the_way" }), "America/New_York", settings),
    ).toBeNull();
    expect(reminderLine(job("c3", { status: "arrived" }), "America/New_York", settings)).toBeNull();
    expect(reminderLine(job("c4"), "America/New_York", off)).toBeNull();
  });

  it("given the settings are not read yet, when a job shows, then the reminder shows (the default is on)", () => {
    expect(reminderLine(job("c1"), "America/New_York", new Map())).not.toBeNull();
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

describe("subtitle", () => {
  it("given businesses, when My schedule shows, then the subtitle names their number and the reminder lead", () => {
    expect(subtitle(2)).toBe("2 businesses · a reminder 30 min before each scheduled job");
    expect(subtitle(1)).toBe("1 business · a reminder 30 min before each scheduled job");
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
