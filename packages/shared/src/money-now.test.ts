import { describe, expect, it } from "vitest";
import type { JobsToSettle, JobToSettle, ListedBalance } from "./contract/ledger";
import { moneyNow, unpaidDays, unpaidJobs } from "./money-now";

const balance = (balanceCents: number, jobs: number) =>
  ({
    techId: String(balanceCents),
    techName: "Dana",
    balanceCents,
    jobs,
    settledAt: null,
  }) as ListedBalance;
const list = (change: Partial<JobsToSettle["totals"]> = {}, jobCount = 1) =>
  ({
    counts: { all: 9, techs: 6, customers: 3 },
    totals: { techsOweCents: 0, youOweCents: 0, customersOweCents: 54000, ...change },
    groups: jobCount ? [{ kind: "customers", jobs: [{ jobId: "1" }], jobCount }] : [],
  }) as unknown as JobsToSettle;

describe("moneyNow", () => {
  it("says what the techs owe first, with all the numbers", () => {
    expect(moneyNow([balance(-25448, 2), balance(-6338, 3), balance(10500, 1)], list())).toEqual({
      says: "techsOwe",
      techsOweCents: 31786,
      techsOweJobs: 5,
      youOweCents: 10500,
      customersOweCents: 54000,
      jobsToSettle: 9,
    });
  });

  it("says what you owe, then customers, then that all is settled", () => {
    expect(moneyNow([balance(10500, 1)], list()).says).toBe("youOwe");
    expect(moneyNow([balance(0, 0)], list()).says).toBe("customersOwe");
    expect(moneyNow([], list({}, 0)).says).toBe("settled");
  });

  it("has no customers' sum for who may not see it, nor before the list is read", () => {
    expect(moneyNow([], list({ customersOweCents: null }, 0)).customersOweCents).toBeNull();
    expect(moneyNow([], undefined)).toMatchObject({ customersOweCents: null, jobsToSettle: null });
  });
});

describe("unpaid jobs", () => {
  it("gives what was sent and how many there are", () => {
    expect(unpaidJobs(list({}, 4))).toMatchObject({ jobs: [{ jobId: "1" }], count: 4 });
    expect(unpaidJobs(undefined)).toEqual({ jobs: [], count: 0 });
  });

  it("counts the days from the invoice, else from the close on the business's calendar", () => {
    const now = new Date("2027-01-02T15:00:00.000Z");
    const look = { timeZone: "America/New_York", now };
    const job = (closedAt: string, invoice: { days: number } | null = null) =>
      unpaidDays({ closedAt, invoice } as JobToSettle, look);

    // 11 PM in New York the day before.
    expect(job("2027-01-02T04:00:00.000Z")).toEqual({ days: 1, isLate: false });
    expect(job("2026-12-14T15:00:00.000Z")).toEqual({ days: 19, isLate: true });
    expect(job("2026-12-14T15:00:00.000Z", { days: 3 })).toEqual({ days: 3, isLate: false });
  });
});
