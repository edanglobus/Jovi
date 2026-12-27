// B458 acceptance: what a card title may say. Rows come in the answer's order.
// Spec: agent-os/specs/2026-12-23-0004-owner-insights-api
import { describe, expect, it } from "vitest";
import {
  areasTitle,
  bestMonth,
  busiestTime,
  jobTypesTitle,
  leadSourcesTitle,
  sameJobTitle,
  techsTitle,
  whereMoneyWentTitle,
} from "./titles";

const LOCKOUT = "0193b6a0-7c00-7000-8000-0000000000e1";
const REKEY = "0193b6a0-7c00-7000-8000-0000000000e2";
const SAFE = "0193b6a0-7c00-7000-8000-0000000000e3";
const DANI = "0193b6a0-7c00-7000-8000-0000000000a3";
const CARLOS = "0193b6a0-7c00-7000-8000-0000000000a4";

describe("whereMoneyWentTitle", () => {
  it("given $19,065 charged and $10,474 kept, then the title says 5494 basis points", () => {
    const title = whereMoneyWentTitle({ chargedCents: 1906500, keptCents: 1047400 });

    expect(title).toEqual({ kind: "kept_share", keptBasisPoints: 5494 });
  });

  it("given parts that cost more than the business share, then the title says nothing_kept", () => {
    const title = whereMoneyWentTitle({ chargedCents: 4000, keptCents: -600 });

    expect(title).toEqual({ kind: "nothing_kept" });
  });

  it("given nothing charged, then the title says nothing_kept", () => {
    const title = whereMoneyWentTitle({ chargedCents: 0, keptCents: 0 });

    expect(title).toEqual({ kind: "nothing_kept" });
  });
});

describe("bestMonth", () => {
  it("given two months with the same most kept, then the latest is the best", () => {
    const best = bestMonth([
      { month: "2026-10", jobsDone: 5, keptCents: 9000 },
      { month: "2026-11", jobsDone: 5, keptCents: 9000 },
      { month: "2026-12", jobsDone: 5, keptCents: 100 },
    ]);

    expect(best).toBe("2026-11");
  });

  it("given a month whose kept money is only partly known, then no month is named the best", () => {
    const best = bestMonth([
      { month: "2026-11", jobsDone: 5, keptCents: 9000 },
      { month: "2026-12", jobsDone: 9, keptCents: 100, keptUnknownJobs: 1 },
    ]);

    expect(best).toBeNull();
  });

  it("given no month with 3 jobs, then there is no best month", () => {
    const best = bestMonth([{ month: "2026-12", jobsDone: 2, keptCents: 9000 }]);

    expect(best).toBeNull();
  });

  it("given no month that kept more than 0, then there is no best month", () => {
    const best = bestMonth([
      { month: "2026-11", jobsDone: 5, keptCents: -900 },
      { month: "2026-12", jobsDone: 5, keptCents: 0 },
    ]);

    expect(best).toBeNull();
  });
});

describe("jobTypesTitle", () => {
  const lockouts = { jobTypeId: LOCKOUT, jobsDone: 60, keptCents: 588000 };

  it("given a safe opening at $276 per job and lockouts, the most kept, at $98, then the title says 2.8 times", () => {
    const safe = { jobTypeId: SAFE, jobsDone: 5, keptCents: 138000 };

    const title = jobTypesTitle([lockouts, safe]);

    expect(title).toEqual({
      kind: "most_kept_and_best_per_job",
      mostKeptId: LOCKOUT,
      bestPerJobId: SAFE,
      timesTenths: 28,
    });
  });

  // Spec: agent-os/specs/2026-12-27-0930-import-past-jobs (B855)
  it("given imported jobs whose file doesn't say what was kept, then the best per job counts only the known ones", () => {
    const safe = { jobTypeId: SAFE, jobsDone: 9, keptCents: 138000, keptUnknownJobs: 4 };
    const mostlyUnknown = { jobTypeId: REKEY, jobsDone: 9, keptCents: 138000, keptUnknownJobs: 7 };

    expect(jobTypesTitle([lockouts, safe])).toMatchObject({ bestPerJobId: SAFE, timesTenths: 28 });
    expect(jobTypesTitle([lockouts, mostlyUnknown])).toMatchObject({ kind: "most_kept" });
  });

  it("given a job type with 2 jobs, then it is never named as the best per job", () => {
    const safe = { jobTypeId: SAFE, jobsDone: 2, keptCents: 138000 };

    const title = jobTypesTitle([lockouts, safe]);

    expect(title).toEqual({ kind: "most_kept", mostKeptId: LOCKOUT });
  });

  it("given the job type that kept the most has 2 jobs, then no type is named as bringing the most", () => {
    const safe = { jobTypeId: SAFE, jobsDone: 2, keptCents: 900000 };

    const title = jobTypesTitle([safe, lockouts]);

    expect(title).toEqual({ kind: "not_enough_jobs" });
  });

  it("given the most kept type is also the best per job, then only the most kept is named", () => {
    const rekey = { jobTypeId: REKEY, jobsDone: 10, keptCents: 20000 };

    const title = jobTypesTitle([lockouts, rekey]);

    expect(title).toEqual({ kind: "most_kept", mostKeptId: LOCKOUT });
  });

  it("given another type under 1.1 times better per job after rounding, then only the most kept is named", () => {
    // $102.80 against $98 is 1.049 times: 1.0 after rounding.
    const rekey = { jobTypeId: REKEY, jobsDone: 10, keptCents: 102800 };

    const title = jobTypesTitle([lockouts, rekey]);

    expect(title).toEqual({ kind: "most_kept", mostKeptId: LOCKOUT });
  });

  it.each([0, -600])("given no type that kept more than 0 (%i), then there is no title", (top) => {
    const title = jobTypesTitle([
      { ...lockouts, keptCents: top },
      { jobTypeId: REKEY, jobsDone: 2, keptCents: -900 },
    ]);

    expect(title).toBeNull();
  });

  it("given no job ever, then the title says no_jobs", () => {
    const title = jobTypesTitle([]);

    expect(title).toEqual({ kind: "no_jobs" });
  });
});

describe("techsTitle", () => {
  const dani = { techId: DANI, jobsDone: 40, chargedCents: 900000 };

  it("given one tech with jobs, then the title says one_tech", () => {
    const title = techsTitle([dani, { techId: CARLOS, jobsDone: 0, chargedCents: 0 }]);

    expect(title).toEqual({ kind: "one_tech", techId: DANI });
  });

  it("given two techs, then the title names the most charged and the biggest average", () => {
    const title = techsTitle([dani, { techId: CARLOS, jobsDone: 27, chargedCents: 700000 }]);

    expect(title).toEqual({
      kind: "most_charged",
      techId: DANI,
      biggestAverageTechId: CARLOS,
    });
  });

  it("given a tech with 2 jobs and a bigger average, then they are not named", () => {
    const title = techsTitle([dani, { techId: CARLOS, jobsDone: 2, chargedCents: 100000 }]);

    expect(title).toEqual({ kind: "most_charged", techId: DANI, biggestAverageTechId: DANI });
  });

  it("given no job ever, then the title says no_jobs", () => {
    const title = techsTitle([]);

    expect(title).toEqual({ kind: "no_jobs" });
  });
});

describe("sameJobTitle", () => {
  const row = {
    jobTypeId: LOCKOUT,
    averageCents: 15000,
    othersAverageCents: 14000 as number | null,
    isTooFew: false,
  };

  it("given two job types to compare, then the biggest difference is named, above or below", () => {
    const rekey = { ...row, jobTypeId: REKEY, averageCents: 9000, othersAverageCents: 12000 };

    const title = sameJobTitle([row, rekey]);

    expect(title).toEqual({ kind: "charges_less", jobTypeId: REKEY, differenceCents: 3000 });
  });

  it("given a job type this tech or the others did 2 times, then it is too few to compare and never named", () => {
    const safe = { ...row, jobTypeId: SAFE, averageCents: 90000, isTooFew: true };

    const title = sameJobTitle([row, safe]);

    expect(title).toEqual({ kind: "charges_more", jobTypeId: LOCKOUT, differenceCents: 1000 });
  });

  it("given a job type no other tech did, then nothing is named", () => {
    const title = sameJobTitle([{ ...row, othersAverageCents: null, isTooFew: true }]);

    expect(title).toEqual({ kind: "not_enough_jobs" });
  });

  it("given the same average price, then the title says same_price", () => {
    const title = sameJobTitle([{ ...row, othersAverageCents: 15000 }]);

    expect(title).toEqual({ kind: "same_price" });
  });
});

describe("busiestTime", () => {
  const block = (weekday: number, startHour: number, jobs: number, jobsInMonth = 0) => ({
    weekday,
    startHour,
    jobs,
    jobsInMonth,
  });

  it("given most jobs on Friday from 4 to 8 PM, then the title says so, with how many of the month's jobs came in those hours", () => {
    const title = busiestTime([block(1, 8, 9, 9), block(5, 16, 10, 4), block(5, 18, 12, 5)]);

    expect(title).toEqual({
      kind: "busiest",
      weekday: 5,
      fromHour: 16,
      toHour: 20,
      jobs: 22,
      jobsInMonth: 9,
    });
  });

  it("given no 4 hours with 3 jobs, then no time is named", () => {
    const title = busiestTime([block(5, 16, 2), block(5, 20, 2), block(6, 18, 2)]);

    expect(title).toEqual({ kind: "not_enough_jobs" });
  });

  it("given late Friday and early Saturday jobs, then the two days never join into one time", () => {
    const title = busiestTime([block(5, 22, 2), block(6, 0, 2)]);

    expect(title).toEqual({ kind: "not_enough_jobs" });
  });

  it("given a tie, then more jobs in the asked month wins, then the first day from Monday", () => {
    const byMonth = busiestTime([block(1, 8, 4, 1), block(3, 8, 4, 2)]);
    const byDay = busiestTime([block(0, 8, 4, 1), block(1, 8, 4, 1)]);

    expect(byMonth).toMatchObject({ kind: "busiest", weekday: 3 });
    expect(byDay).toMatchObject({ kind: "busiest", weekday: 1 });
  });
});

describe("areasTitle and leadSourcesTitle", () => {
  it("given most jobs with no area, or no lead source set, then that row is never named", () => {
    const areas = areasTitle([
      { area: "Austin", jobsDone: 4, keptCents: 5000 },
      { area: null, jobsDone: 40, keptCents: 90000 },
    ]);
    const sources = leadSourcesTitle([
      { leadSource: "google", jobsDone: 5 },
      { leadSource: null, jobsDone: 40 },
    ]);

    expect(areas).toEqual({ kind: "most_kept", area: "Austin", keptCents: 5000 });
    expect(sources).toEqual({ kind: "most_jobs", leadSource: "google", jobs: 5 });
  });

  it("given no area that kept more than 0, then there is no title", () => {
    const title = areasTitle([
      { area: "Austin", jobsDone: 4, keptCents: 0 },
      { area: "Waco", jobsDone: 3, keptCents: -5000 },
      { area: null, jobsDone: 40, keptCents: 90000 },
    ]);

    expect(title).toBeNull();
  });

  it("given a top area or lead source with 2 jobs, then none is named", () => {
    const areas = areasTitle([{ area: "Austin", jobsDone: 2, keptCents: 5000 }]);
    const sources = leadSourcesTitle([{ leadSource: "google", jobsDone: 2 }]);

    expect([areas, sources]).toEqual([{ kind: "not_enough_jobs" }, { kind: "not_enough_jobs" }]);
  });
});
