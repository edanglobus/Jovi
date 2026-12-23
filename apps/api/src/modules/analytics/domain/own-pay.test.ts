// B459 acceptance, the rule lines: a tech's own numbers and which day, month and job type is named.
// Spec: agent-os/specs/2026-12-23-0031-tech-pay-days
import { describe, expect, it } from "vitest";
import { bestEarned, ownNumbersOf, paysBestTitle, payTypeRows } from "./own-pay";

const day = (n: number, jobsDone: number, earningsCents: number, jobsCanceled = 0) => ({
  day: n,
  jobsDone,
  earningsCents,
  jobsCanceled,
});
const type = (id: string, jobsDone: number, earningsCents: number, name = id) => ({
  jobTypeId: id,
  key: id,
  name,
  jobsDone,
  earningsCents,
});

describe("ownNumbersOf", () => {
  it("given 32 jobs on 17 days, then `daysWorked` is 17 and the pay per day is earnings / 17, half up", () => {
    const days = Array.from({ length: 17 }, (_, index) =>
      day(index + 1, index < 15 ? 2 : 1, index === 0 ? 84008 : 1000),
    );

    const numbers = ownNumbersOf(days);

    expect(numbers).toEqual({
      earningsCents: 100008,
      jobsDone: 32,
      jobsCanceled: 0,
      daysWorked: 17,
      averageEarningsCents: 3125,
      earningsPerDayCents: 5883,
    });
  });

  it("given earnings that end in half a cent per day and per job, then both averages round up", () => {
    const numbers = ownNumbersOf([day(1, 1, 5001), day(2, 1, 5000)]);

    expect(numbers).toMatchObject({ averageEarningsCents: 5001, earningsPerDayCents: 5001 });
  });

  it("given a job of 0 dollars, then it counts as a job done and its day as worked, and adds no money", () => {
    const numbers = ownNumbersOf([day(1, 1, 7000), day(2, 1, 0)]);

    expect(numbers).toMatchObject({ earningsCents: 7000, jobsDone: 2, daysWorked: 2 });
  });

  it("given a month with no done job, then both averages are null and a day with only a canceled job is not worked", () => {
    const numbers = ownNumbersOf([day(3, 0, 0, 2)]);

    expect(numbers).toEqual({
      earningsCents: 0,
      jobsDone: 0,
      jobsCanceled: 2,
      daysWorked: 0,
      averageEarningsCents: null,
      earningsPerDayCents: null,
    });
  });
});

// Days and months come oldest first.
describe("bestEarned", () => {
  it("given December 18 with 3 jobs earned the most, then it is the best day", () => {
    const best = bestEarned([day(5, 4, 20000), day(18, 3, 30000), day(20, 5, 10000)]);

    expect(best?.day).toBe(18);
  });

  it("given the day or month that earned the most has 2 jobs, then none is named", () => {
    const best = bestEarned([day(5, 4, 20000), day(18, 2, 30000)]);

    expect(best).toBeNull();
  });

  it("given two days or months that earned the same most, then the latest is named", () => {
    const best = bestEarned([day(5, 3, 20000), day(18, 3, 20000), day(20, 3, 100)]);

    expect(best?.day).toBe(18);
  });

  it.each([0, -600])("given none earned above 0 (%i), then none is named", (most) => {
    const best = bestEarned([day(5, 3, most), day(18, 3, -900)]);

    expect(best).toBeNull();
  });

  it("given no day, then none is named", () => {
    const best = bestEarned([]);

    expect(best).toBeNull();
  });
});

describe("what pays you best", () => {
  it("given safe openings at $162 a job for 2 jobs and smart lock installs at $77 for 4, then safe openings come first with `isTooFew` and the title names smart lock installs with 7700", () => {
    const rows = payTypeRows([type("smart", 4, 30800), type("safe", 2, 32400)]);

    const title = paysBestTitle(rows);

    expect(rows).toEqual([
      { ...type("safe", 2, 32400), averageEarningsCents: 16200, isTooFew: true },
      { ...type("smart", 4, 30800), averageEarningsCents: 7700, isTooFew: false },
    ]);
    expect(title).toEqual({ kind: "pays_best", jobTypeId: "smart", averageEarningsCents: 7700 });
  });

  it("given types that pay the same per job, then the most earned comes first, then name, then id", () => {
    const rows = payTypeRows([
      type("d", 3, 3000, "Rekey"),
      type("c", 3, 3000, "Rekey"),
      type("b", 3, 3000, "Lockout"),
      type("a", 4, 4000, "Smart lock"),
    ]);

    expect(rows.map((row) => row.jobTypeId)).toEqual(["a", "b", "c", "d"]);
  });

  it("given only job types with under 3 jobs, then the title says `not_enough_jobs`; with no done job, `no_jobs`", () => {
    const titles = [paysBestTitle(payTypeRows([type("safe", 2, 32400)])), paysBestTitle([])];

    expect(titles).toEqual([{ kind: "not_enough_jobs" }, { kind: "no_jobs" }]);
  });

  // 1 cent over 3 jobs is $0 a job to a reader, and the contract names 1 cent or more.
  it.each([0, -600, 1])("given none with 3 paid above 0 (%i), then the title is null", (earned) => {
    const title = paysBestTitle(payTypeRows([type("safe", 2, 32400), type("rekey", 3, earned)]));

    expect(title).toBeNull();
  });
});
