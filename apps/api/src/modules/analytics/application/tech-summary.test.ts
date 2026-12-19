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
