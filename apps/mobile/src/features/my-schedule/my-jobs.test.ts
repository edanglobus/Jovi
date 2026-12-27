// Spec: agent-os/specs/2026-12-15-0118-my-jobs
// The app has no component test runner, so these test the feature logic the screen calls.
import type { JobListItem, MySchedule, ScheduleJob } from "@jovi/shared";
import { describe, expect, it } from "vitest";
import {
  agendaGroups,
  earlierJobs,
  earlierJobsSearch,
  earlierQueryTiming,
  reminderLine,
  rowBusiness,
  rowOpen,
  SCHEDULE_REFRESH_MS,
  scheduleView,
  statusPill,
  timeLabel,
} from "./schedule";

const KEY_PRO = "0193b6a0-7c00-7000-8000-00000000000a";
const BOB_LOCKS = "0193b6a0-7c00-7000-8000-00000000000b";
const GONE_BIZ = "0193b6a0-7c00-7000-8000-00000000000c";
const ME = "0193b6a0-7c00-7000-8000-0000000000e1";
const OTHER_TECH = "0193b6a0-7c00-7000-8000-0000000000e2";
const CUSTOMER = "0193b6a0-7c00-7000-8000-0000000000f1";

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

// A row from POST /v1/jobs/search: a job of mine that started yesterday and is still open.
const row = (id: string, parts: Partial<JobListItem> = {}): JobListItem => ({
  id: `0193b6a0-7c00-7000-8000-0000000000${id}`,
  businessId: KEY_PRO,
  number: 1001,
  status: "arrived",
  urgent: false,
  jobType: { name: "House lockout", icon: "home" },
  customerId: CUSTOMER,
  customerName: "Ann",
  address: "9 Elm St",
  techId: ME,
  techName: "Me",
  start: "2026-12-14T21:00:00.000Z",
  closedAt: null,
  amountCents: null,
  paymentMethod: null,
  unpaidInvoice: null,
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

const short = (ids: { id: string }[]) => ids.map((j) => j.id.slice(-2));

describe("open a job from My schedule", () => {
  it("given a job on My schedule, when I tap its row, then the job screen opens for that job and its business", () => {
    const shown = job("a1", { businessId: BOB_LOCKS });

    const target = rowOpen(shown);

    expect(target).toEqual({ businessId: BOB_LOCKS, jobId: shown.id });
  });

  it("given a job the owner gave me by direct assign for today, when I open My schedule, then it shows and its row opens the job, with no offer notification needed", () => {
    // Direct assign: accepted with tech = me, no offer step.
    const assigned = job("a2", { status: "accepted" });

    const groups = agendaGroups(schedule({ jobs: [assigned] }), null, []);
    const first = groups[0]?.jobs[0];

    expect(short(groups.flatMap((g) => g.jobs))).toEqual(["a2"]);
    expect(first && rowOpen(first)).toEqual({ businessId: KEY_PRO, jobId: assigned.id });
  });
});

describe("earlier jobs search", () => {
  it("given I see every job in my business, when earlier jobs are read, then the request asks only for still-open jobs whose tech is me that started before today, one page of 100", () => {
    const search = earlierJobsSearch(ME, [keyPro]);

    expect(search).toEqual({
      statuses: ["accepted", "on_the_way", "arrived"],
      techIds: [ME],
      // Midnight Dec 15 in New York, so today's started jobs don't fill the page.
      to: "2026-12-15T05:00:00.000Z",
      limit: 100,
    });
  });

  it("given businesses in two zones, when earlier jobs are read, then the search stops at the latest start of today among them, so no business's yesterday is missed", () => {
    // Chicago midnight (06:00 UTC) comes after New York midnight (05:00 UTC).
    const search = earlierJobsSearch(ME, [bobLocks, keyPro]);

    expect(search?.to).toBe("2026-12-15T06:00:00.000Z");
  });

  it("given an open Chicago job that started 23:30 Dec 14 Chicago time (05:30 UTC, already Dec 15 in New York), when earlier jobs show, then it is a row and a New York job at that time is not", () => {
    const both = schedule({ businesses: [keyPro, bobLocks] });
    const rows = [
      row("d1", { businessId: BOB_LOCKS, start: "2026-12-15T05:30:00.000Z" }),
      row("d2", { businessId: KEY_PRO, start: "2026-12-15T05:30:00.000Z" }),
    ];
    const search = earlierJobsSearch(ME, both.businesses);

    const earlier = earlierJobs(both, rows, ME);

    expect((rows[0]?.start ?? "") < (search?.to ?? "")).toBe(true);
    expect(short(earlier)).toEqual(["d1"]);
    expect(earlier[0]?.day).toBe("2026-12-14");
  });

  it("given no business on My schedule, when earlier jobs would be read, then there is no search", () => {
    expect(earlierJobsSearch(ME, [])).toBeNull();
  });
});

describe("earlierJobs", () => {
  it("given a job I took that started before my business's today and is still open, when My schedule shows, then it becomes a row on its start's date in the business zone", () => {
    // 02:00 UTC on Dec 14 is still Dec 13 in New York.
    const rows = [row("b1", { start: "2026-12-14T02:00:00.000Z", status: "on_the_way" })];

    const earlier = earlierJobs(schedule(), rows, ME);

    expect(earlier).toEqual([
      expect.objectContaining({
        id: rows[0]?.id,
        businessId: KEY_PRO,
        status: "on_the_way",
        start: "2026-12-14T02:00:00.000Z",
        day: "2026-12-13",
        address: "9 Elm St",
        jobType: { name: "House lockout", icon: "home" },
      }),
    ]);
  });

  it("given such a job, when it shows, then it has its time in the business zone, business name, job type, address and status pill, and no reminder line", () => {
    const rows = [row("b2", { status: "accepted", start: "2026-12-14T19:00:00.000Z" })];

    const [earlier] = earlierJobs(schedule(), rows, ME);

    expect(earlier).toBeDefined();
    if (!earlier) return;
    expect(timeLabel(earlier, "America/New_York")).toBe("2:00 PM");
    expect(rowBusiness(schedule(), earlier)).toEqual({
      name: "Key Pro",
      timeZone: "America/New_York",
    });
    expect(earlier.jobType.name).toBe("House lockout");
    expect(earlier.address).toBe("9 Elm St");
    expect(statusPill(earlier.status)).toEqual({ tone: "neutral", label: "Accepted" });
    expect(reminderLine(earlier, "America/New_York", new Map())).toBeNull();
  });

  it("given earlier jobs on the way or arrived, when they show, then their status says On the way or Arrived", () => {
    const rows = [
      row("b4", { status: "on_the_way", start: "2026-12-14T15:00:00.000Z" }),
      row("b5", { status: "arrived", start: "2026-12-14T16:00:00.000Z" }),
    ];

    const pills = earlierJobs(schedule(), rows, ME).map((j) => statusPill(j.status));

    expect(pills).toEqual([
      { tone: "info", hollow: true, label: "On the way" },
      { tone: "info", label: "Arrived" },
    ]);
  });

  it("given two earlier jobs on one day, sent newest first by the search, when they show, then the earlier start comes first, as on agenda days", () => {
    const rows = [
      row("b6", { start: "2026-12-14T21:00:00.000Z" }),
      row("b7", { start: "2026-12-14T15:00:00.000Z" }),
    ];

    const earlier = earlierJobs(schedule(), rows, ME);
    const groups = agendaGroups(schedule(), null, earlier);

    expect(short(earlier)).toEqual(["b7", "b6"]);
    expect(groups.map((g) => short(g.jobs))).toEqual([["b7", "b6"]]);
  });

  it("given an earlier job with no address, when it shows, then the address is empty", () => {
    const rows = [row("b3", { address: null })];

    const [earlier] = earlierJobs(schedule(), rows, ME);

    expect(earlier?.address).toBe("");
  });

  it("given a job of mine that is done, canceled or deleted, or a job that starts today or later, when the earlier jobs are read, then it is not added a second time and closed jobs never show", () => {
    const today = job("c1");
    const rows = [
      row("c1", { start: today.start, status: "accepted" }),
      row("c2", { status: "done", closedAt: "2026-12-14T22:00:00.000Z" }),
      row("c3", { status: "canceled", closedAt: "2026-12-14T22:00:00.000Z" }),
      // Deleted is no job status the API sends; a stray one must still be dropped.
      row("c4", { status: "deleted" as unknown as JobListItem["status"] }),
      row("c5", { status: "arrived" }),
    ];

    const earlier = earlierJobs(schedule({ jobs: [today] }), rows, ME);

    expect(short(earlier)).toEqual(["c5"]);
  });

  it("given I see every job in my business, when earlier jobs are read, then a row with another tech or no tech is dropped", () => {
    const rows = [
      row("d1", { techId: OTHER_TECH }),
      row("d2", { techId: null }),
      row("d3", { techId: ME }),
    ];

    const earlier = earlierJobs(schedule(), rows, ME);

    expect(short(earlier)).toEqual(["d3"]);
  });

  it("given a job of a business not in My schedule's business list, when earlier jobs are read, then it does not show", () => {
    const rows = [row("e1", { businessId: GONE_BIZ }), row("e2", { businessId: BOB_LOCKS })];

    const earlier = earlierJobs(schedule({ businesses: [keyPro, bobLocks] }), rows, ME);

    expect(short(earlier)).toEqual(["e2"]);
  });
});

describe("agendaGroups with earlier jobs", () => {
  it("given a still-open job from before today, when My schedule shows, then it shows under its own plain date, above today", () => {
    const earlier = [job("f1", { day: "2026-12-10", start: "2026-12-10T15:00:00.000Z" })];
    const jobs = [job("f2")];

    const groups = agendaGroups(schedule({ jobs }), null, earlier);

    expect(groups.map((g) => g.title)).toEqual(["Thu, Dec 10", "Today · Tue, Dec 15"]);
    expect(groups.map((g) => short(g.jobs))).toEqual([["f1"], ["f2"]]);
  });

  it("given a picked business chip, when earlier jobs show, then only that business's earlier jobs show", () => {
    const earlier = [
      job("g1", { day: "2026-12-14", start: "2026-12-14T15:00:00.000Z" }),
      job("g2", { businessId: BOB_LOCKS, day: "2026-12-14", start: "2026-12-14T16:00:00.000Z" }),
    ];

    const groups = agendaGroups(schedule({ businesses: [keyPro, bobLocks] }), BOB_LOCKS, earlier);

    expect(groups.flatMap((g) => short(g.jobs))).toEqual(["g2"]);
  });

  it('given a business with only earlier jobs, when its chip is picked, then "Nothing booked for these days" does not show', () => {
    const earlier = [
      job("h1", { businessId: BOB_LOCKS, day: "2026-12-14", start: "2026-12-14T16:00:00.000Z" }),
    ];
    const groups = agendaGroups(
      schedule({ businesses: [keyPro, bobLocks], jobs: [job("h2")] }),
      BOB_LOCKS,
      earlier,
    );

    const view = scheduleView({ state: "ready", hasData: true, groups: groups.length, chips: 3 });

    expect(view.card).toBeNull();
    expect(view.agenda).toBe(true);
  });

  it("given the earlier jobs read fails or I am offline, when My schedule shows, then the week's agenda still shows as before, and earlier jobs show again once read", () => {
    const sched = schedule({ jobs: [job("i1")] });
    const later = [job("i2", { day: "2026-12-14", start: "2026-12-14T15:00:00.000Z" })];

    const failed = agendaGroups(sched, null, undefined);
    const readAgain = agendaGroups(sched, null, later);

    expect(failed.map((g) => short(g.jobs))).toEqual([["i1"]]);
    expect(readAgain.map((g) => short(g.jobs))).toEqual([["i2"], ["i1"]]);
  });
});

describe("earlierQueryTiming", () => {
  it("given My schedule is on screen and the app in front, when 15 s pass, then the earlier jobs are read again with the agenda; off screen or in the background they stop", () => {
    const on = earlierQueryTiming({ appActive: true, focused: true });
    const background = earlierQueryTiming({ appActive: false, focused: true });
    const offScreen = earlierQueryTiming({ appActive: true, focused: false });

    expect(on).toEqual({ refetchInterval: SCHEDULE_REFRESH_MS, staleTime: 0, gcTime: 0 });
    expect(SCHEDULE_REFRESH_MS).toBe(15_000);
    expect(background.refetchInterval).toBe(false);
    expect(offScreen.refetchInterval).toBe(false);
  });
});
