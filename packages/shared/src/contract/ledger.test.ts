// Spec: agent-os/specs/2026-12-14-0600-ledger-balance
import { describe, expect, it } from "vitest";
import {
  apiRoutes,
  closeSettlement,
  correctJobAmount,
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
