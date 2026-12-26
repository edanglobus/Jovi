// Spec: agent-os/specs/2026-12-25-2330-jobs-to-settle (B670).
import { describe, expect, it } from "vitest";
import {
  isAllSettled,
  isLateToPay,
  type JobsToSettle,
  type JobToSettle,
  type SettleGroup,
  settleGroupJobs,
  settleGroupsOf,
  settleListSides,
  settleSideOf,
} from ".";

const group = (kind: string, sent: number, jobCount = sent): SettleGroup => ({
  kind,
  techId: null,
  techName: null,
  totalCents: 100,
  jobCount,
  settledAt: null,
  jobs: Array.from({ length: sent }, (_, i) => ({ jobNumber: i + 1 }) as JobToSettle),
});
const list = (groups: SettleGroup[], customersOweCents: number | null = 0): JobsToSettle => ({
  counts: { all: 0, techs: 0, customers: 0 },
  totals: { techsOweCents: 0, youOweCents: 0, customersOweCents },
  groups,
});

describe("jobs to settle", () => {
  it("Given a filter, then only its groups show, and a kind the app doesn't know never does", () => {
    const all = list([group("pay_to_set", 1), group("customers", 1), group("tech", 1)]);

    const kinds = (["all", "techs", "customers"] as const).map((side) =>
      settleGroupsOf(all, side).map((one) => one.kind),
    );

    expect(kinds).toEqual([["customers", "tech"], ["tech"], ["customers"]]);
  });

  it("Given a filter with no group left, then All is on while others remain; with groups it stays", () => {
    const sides = [
      settleSideOf(list([group("tech", 1)]), "customers"),
      settleSideOf(list([group("customers", 1)]), "techs"),
      settleSideOf(list([group("tech", 1)]), "techs"),
    ];

    expect(sides).toEqual(["all", "all", "techs"]);
  });

  it("Given a balance with no job, then it is not all settled; given no group, then it is", () => {
    const answers = [list([group("tech", 0)]), list([])].map(isAllSettled);

    expect(answers).toEqual([false, true]);
  });

  it("Given a person who may not see the customers group, then there is no Customers filter", () => {
    const sides = [list([], null), list([])].map(settleListSides);

    expect(sides).toEqual([
      ["all", "techs"],
      ["all", "techs", "customers"],
    ]);
  });

  it("Given a group, then 2 jobs show with how many more, and once open the ones not sent", () => {
    const views = [
      settleGroupJobs(group("tech", 2), false),
      settleGroupJobs(group("tech", 6), false),
      settleGroupJobs(group("tech", 6), true),
      settleGroupJobs(group("tech", 50, 62), false),
      settleGroupJobs(group("tech", 50, 62), true),
    ].map(({ jobs, hidden, elsewhere }) => [jobs.length, hidden, elsewhere]);

    expect(views).toEqual([
      [2, 0, 0],
      [2, 4, 0],
      [6, 0, 0],
      [2, 60, 0],
      [50, 0, 12],
    ]);
  });

  it("Given a customer waiting 7 days, then it is not late; 8 days is", () => {
    expect([7, 8].map(isLateToPay)).toEqual([false, true]);
  });
});
