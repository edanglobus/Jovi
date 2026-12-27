import type { JobListItem, JobSearchPage } from "@jovi/shared";
import { describe, expect, it } from "vitest";
import { techSheet } from "./tech-summary";

const BUSINESS = "00000000-0000-4000-8000-000000000001";
const TECH = "00000000-0000-4000-8000-000000000002";

const job = (status: JobListItem["status"], amountCents: number | null) =>
  ({ businessId: BUSINESS, techId: TECH, techName: "Mike", status, amountCents }) as JobListItem;

const totals = [{ businessId: BUSINESS }] as JobSearchPage["totals"];

/** The Average cell of the one tech line. */
const averageOf = (jobs: JobListItem[]) => techSheet(jobs, totals, false).rows[0]?.at(5);

describe("techSheet average", () => {
  it("given done jobs whose average is whole cents, when built, then the average is exact", () => {
    expect(averageOf([job("done", 17513)])).toBe(175.13);
  });

  it("given an average of exactly half a cent, when built, then it rounds up", () => {
    // 101 cents over 2 jobs = 50.5 cents
    expect(averageOf([job("done", 100), job("done", 1)])).toBe(0.51);
  });

  it("given an average under half a cent, when built, then it rounds down", () => {
    // 100 cents over 3 jobs = 33.33 cents
    expect(averageOf([job("done", 50), job("done", 25), job("done", 25)])).toBe(0.33);
  });

  it("given no done job, when built, then the average is empty", () => {
    expect(averageOf([job("canceled", null), job("on_the_way", null)])).toBeNull();
  });
});

// Spec: agent-os/specs/2026-12-26-0900-tax-on-top/b721.md (B721).
describe("techSheet with tax", () => {
  const taxed = (amountCents: number, taxCents: number) => ({
    ...job("done", amountCents),
    taxCents,
  });

  it("R13. Given a tech with a taxed and an untaxed job, when built, then Tax and Total come after Amount and the average stays before tax", () => {
    const sheet = techSheet([taxed(10000, 800), taxed(5000, 0)], totals, false);

    expect(sheet.columns.slice(4)).toEqual(["Amount", "Tax", "Total", "Average"]);
    expect(sheet.rows).toEqual([["Mike", 2, 2, 0, 150, 8, 158, 75]]);
  });

  it("R14. Given no taxed job, when built, then the sheet is exactly today's", () => {
    const sheet = techSheet([taxed(5000, 0), job("canceled", null)], totals, false);

    expect(sheet).toEqual(techSheet([job("done", 5000), job("canceled", null)], totals, false));
    expect(sheet.columns).not.toContain("Tax");
  });
});

// Spec: agent-os/specs/2026-12-27-0930-import-past-jobs (B855)
it("Given imported jobs, when built, then each name of the file has its own line, apart from the team's", () => {
  const imported = (techName: string | null) => ({
    ...job("done", 5000),
    techId: null,
    techName,
    imported: true,
  });

  const sheet = techSheet(
    [imported("Mike"), imported(null), job("done", 7000), imported("Mike")],
    totals,
    false,
  );

  expect(sheet.rows.map((row) => row.slice(0, 2))).toEqual([
    ["Mike", 1],
    ["Mike (imported)", 2],
    ["Unassigned", 1],
  ]);
});
