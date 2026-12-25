// Spec: agent-os/specs/2026-12-14-0600-ledger-balance
import { describe, expect, it } from "vitest";
import {
  apiRoutes,
  closeSettlement,
  correctJobAmount,
  getJobsToSettle,
  getSettlement,
  listBalances,
  listLedgerEntries,
  listSettlements,
  permissionKeySchema,
} from "../index";

const BUSINESS = "0193b6a0-7c00-7000-8000-00000000000a";
const TECH = "0193b6a0-7c00-7000-8000-0000000000a1";

describe("ledger contract", () => {
  it("given the new action, when it is parsed, then balance.view_own is a known permission key", () => {
    expect(permissionKeySchema.safeParse("balance.view_own").success).toBe(true);
  });

  it("given a business, when the balances query is parsed, then it passes; without one it fails", () => {
    expect(listBalances.query.parse({ businessId: BUSINESS })).toEqual({ businessId: BUSINESS });
    expect(listBalances.query.safeParse({}).success).toBe(false);
  });

  // Spec: agent-os/specs/2026-12-23-1433-phone-money-v4 (B381)
  it("Given the route, then it answers `jobs` and `settledAt` as a UTC time", () => {
    const row = { techId: TECH, techName: "Dani", balanceCents: -31000 };
    const answers = (more: object) =>
      listBalances.response.schema.safeParse({ balances: [{ ...row, ...more }] }).success;

    expect(answers({ jobs: 6, settledAt: "2026-12-19T03:00:00.000Z" })).toBe(true);
    expect(answers({ jobs: 0, settledAt: null })).toBe(true);
    expect(answers({})).toBe(false);
    expect(answers({ jobs: -1, settledAt: null })).toBe(false);
    expect(answers({ jobs: 6, settledAt: "2026-12-18T22:00:00-05:00" })).toBe(false);
  });

  it("given a business and a tech, when the entries query is parsed, then the page defaults are set", () => {
    expect(listLedgerEntries.query.parse({ businessId: BUSINESS, techId: TECH })).toEqual({
      businessId: BUSINESS,
      techId: TECH,
      limit: 25,
    });
    expect(listLedgerEntries.query.safeParse({ businessId: BUSINESS }).success).toBe(false);
    expect(
      listLedgerEntries.query.safeParse({ businessId: BUSINESS, techId: TECH, limit: "101" })
        .success,
    ).toBe(false);
  });

  it("given the route list, when it is read, then both reads are GETs for balance.view_own", () => {
    const served = apiRoutes.filter((route) => route.tag === "ledger");
    expect(served.map((route) => [route.method, route.path, route.access])).toEqual([
      ["get", "/v1/jobs-to-settle", "balance.view_all"],
      ["get", "/v1/balances", "balance.view_own"],
      ["get", "/v1/ledger-entries", "balance.view_own"],
      ["post", "/v1/settlements", "settlement.manage"],
      ["get", "/v1/settlements", "balance.view_own"],
      ["get", "/v1/settlements/{settlementId}", "balance.view_own"],
      ["post", "/v1/jobs/{jobId}/close-preview", "job.close"],
      ["get", "/v1/jobs/{jobId}/line", "balance.view_own"],
      ["post", "/v1/jobs/{jobId}/fix-requests", "balance.view_own"],
      ["get", "/v1/fix-requests", "balance.view_own"],
    ]);
  });

  it("given a settlement close, when it is read, then it is idempotent and lists nothing_to_settle", () => {
    expect(closeSettlement.idempotent).toBe(true);
    expect(closeSettlement.body.parse({ businessId: BUSINESS, techId: TECH })).toEqual({
      businessId: BUSINESS,
      techId: TECH,
    });
    expect(closeSettlement.errors.map((e) => e.code)).toContain("nothing_to_settle");
  });

  it("given the settlement reads, when parsed, then the list pages by tech and one opens by id", () => {
    expect(listSettlements.query.parse({ businessId: BUSINESS, techId: TECH })).toEqual({
      businessId: BUSINESS,
      techId: TECH,
      limit: 25,
    });
    expect(getSettlement.params.safeParse({ settlementId: "x" }).success).toBe(false);
  });

  it("given the correction route, when its errors are read, then they are 404 not_found and 409 illegal_status_change, with no job_settled", () => {
    const errors = correctJobAmount.errors.map((e) => `${e.status} ${e.code}`);

    expect(errors).toContain("404 not_found");
    expect(errors).toContain("409 illegal_status_change");
    expect(errors.some((e) => e.includes("job_settled"))).toBe(false);
  });

  it("given the close-week route, when its summary is read, then it does not say the jobs are locked", () => {
    expect(closeSettlement.summary).not.toMatch(/locked/i);
  });
});

// Spec: agent-os/specs/2026-12-25-2330-jobs-to-settle (B669)
describe("jobs to settle contract", () => {
  const empty = {
    counts: { all: 0, techs: 0, customers: 0 },
    totals: { techsOweCents: 0, youOweCents: 0, customersOweCents: 0 },
    groups: [],
  };
  const group = {
    kind: "tech",
    techId: TECH,
    techName: "Dani",
    totalCents: -100,
    jobCount: 0,
    otherCents: -100,
    settledAt: null,
    jobs: [],
  };

  it("Given a caller without `balance.view_all`, then the route asks for that action", () => {
    expect(getJobsToSettle).toMatchObject({
      method: "get",
      path: "/v1/jobs-to-settle",
      access: "balance.view_all",
    });
    expect(apiRoutes).toContain(getJobsToSettle);
    expect(getJobsToSettle.query.safeParse({}).success).toBe(false);
  });

  it('Given no open money, when the list opens, then it says "All settled": an empty answer is valid', () => {
    expect(getJobsToSettle.response.schema.parse(empty)).toEqual(empty);
  });

  it("Given a caller without `job.close`, then that group is left out and its total is null", () => {
    const totals = { ...empty.totals, customersOweCents: null };

    expect(getJobsToSettle.response.schema.safeParse({ ...empty, totals }).success).toBe(true);
  });

  it("Given 1,000 open jobs, then each group has at most 50 jobs, with the full count", () => {
    const job = {
      jobId: TECH,
      jobNumber: 1001,
      jobTypeName: "Rekey",
      customerName: null,
      address: null,
      closedAt: "2026-12-19T03:00:00.000Z",
      techId: TECH,
      techName: "Dani",
      techPercent: 35,
      settledAt: null,
      bothOpen: false,
      cents: -100,
      owes: "tech",
      invoice: null,
    };
    const answers = (listed: number) =>
      getJobsToSettle.response.schema.safeParse({
        ...empty,
        groups: [{ ...group, jobCount: 1000, jobs: Array(listed).fill(job) }],
      }).success;

    expect(answers(50)).toBe(true);
    expect(answers(51)).toBe(false);
  });

  it("Given a group kind an app doesn't know, then the answer is still read", () => {
    const groups = [{ ...group, kind: "pay_to_set" }];

    expect(getJobsToSettle.response.schema.safeParse({ ...empty, groups }).success).toBe(true);
  });
});
