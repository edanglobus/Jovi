// Spec: agent-os/specs/2026-12-18-2201-month-drilldown (This month links, B266). Which bar, row,
// column and highlight links where. Door: `drillLinks(breakdowns)` answers lookups of hrefs
// (built with jobsDrillHref), each keyed like the card's own key:
//   trend[month], jobTypes[jobTypeId], techs[techId], payments[method], sources[leadSource],
//   weekdays["0".."6"], hours["0".."23"], highlights[kind]
// A line with no value ("Not set", no tech) has no entry, so it has no link.
import { DAY_HOURS, type MonthBreakdowns, WEEKDAYS } from "@jovi/shared";
import { describe, expect, it } from "vitest";
import { drillLinks } from "./drill-links";

const DANI = "0193b6a0-7c00-7000-8000-0000000000a3";
const BEA = "0193b6a0-7c00-7000-8000-0000000000a4";
const REKEY = "0193b6a0-7c00-7000-8000-0000000000e1";

const november = (): MonthBreakdowns => ({
  timeZone: "America/Chicago",
  month: "2026-11",
  scope: "business",
  revenueByMonth: ["2026-06", "2026-07", "2026-08", "2026-09", "2026-10", "2026-11"].map(
    (month) => ({ month, revenueCents: 100000 }),
  ),
  bestMonth: "2026-11",
  profitByJobType: [{ jobTypeId: REKEY, name: "Rekey", jobsDone: 4, profitCents: 50000 }],
  byTech: [
    { techId: DANI, name: "Dani", jobsDone: 5, revenueCents: 500000 },
    { techId: BEA, name: "Bea", jobsDone: 3, revenueCents: 300000 },
    { techId: null, name: null, jobsDone: 1, revenueCents: 10000 },
  ],
  byPaymentMethod: [
    { method: "cash", jobsDone: 5, revenueCents: 500000, collectedByTechsCents: 0 },
    { method: "card", jobsDone: 3, revenueCents: 300000, collectedByTechsCents: 0 },
    { method: null, jobsDone: 1, revenueCents: 10000, collectedByTechsCents: 0 },
  ],
  byLeadSource: [
    { leadSource: "google", jobsDone: 5, revenueCents: 500000 },
    { leadSource: "yelp", jobsDone: 3, revenueCents: 300000 },
    { leadSource: null, jobsDone: 1, revenueCents: 10000 },
  ],
  byWeekday: Array.from({ length: WEEKDAYS }, (_, weekday) => ({
    weekday,
    jobsDone: 1,
    revenueCents: 1000,
  })),
  byHour: Array.from({ length: DAY_HOURS }, (_, hour) => ({
    hour,
    jobsDone: 1,
    revenueCents: 1000,
  })),
  highlights: [
    {
      kind: "top_job_type",
      jobTypeId: REKEY,
      name: "Rekey",
      profitCents: 50000,
      jobsDone: 4,
      shareBasisPoints: 5000,
    },
    {
      kind: "top_payment_method",
      method: "cash",
      revenueCents: 500000,
      collectedByTechsCents: 0,
      jobsDone: 5,
      shareBasisPoints: 6000,
    },
    {
      kind: "top_tech",
      techId: DANI,
      name: "Dani",
      revenueCents: 500000,
      jobsDone: 5,
      shareBasisPoints: 6000,
    },
    { kind: "best_month", month: "2026-11", revenueCents: 500000 },
  ],
});

describe("This month drill links", () => {
  it("[L4] Given November's breakdowns, when the rows are linked, then each payment, lead source, job type and tech row links to its value in 2026-11", () => {
    const links = drillLinks(november());

    expect(links.payments.cash).toBe("/jobs?month=2026-11&payment=cash");
    expect(links.payments.card).toBe("/jobs?month=2026-11&payment=card");
    expect(links.sources.google).toBe("/jobs?month=2026-11&source=google");
    expect(links.sources.yelp).toBe("/jobs?month=2026-11&source=yelp");
    expect(links.jobTypes[REKEY]).toBe(`/jobs?month=2026-11&jobType=${REKEY}`);
    expect(links.techs[DANI]).toBe(`/jobs?month=2026-11&tech=${DANI}`);
    expect(links.techs[BEA]).toBe(`/jobs?month=2026-11&tech=${BEA}`);
  });

  it("[L4] Given the Not set and no tech rows, when the rows are linked, then they have no link", () => {
    const links = drillLinks(november());

    expect(Object.keys(links.payments).sort()).toEqual(["card", "cash"]);
    expect(Object.keys(links.sources).sort()).toEqual(["google", "yelp"]);
    expect(Object.keys(links.techs).sort()).toEqual([DANI, BEA].sort());
  });

  it("[L5] Given the weekday card, when its columns are linked, then Sat links to weekday=6 and Sun to weekday=0", () => {
    const links = drillLinks(november());

    expect(links.weekdays["6"]).toBe("/jobs?month=2026-11&weekday=6");
    expect(links.weekdays["0"]).toBe("/jobs?month=2026-11&weekday=0");
  });

  it("[L6] Given the hour card, when its columns are linked, then 9a links to hour=9", () => {
    const links = drillLinks(november());

    expect(links.hours["9"]).toBe("/jobs?month=2026-11&hour=9");
  });

  it("[L7] Given the revenue trend, when its bars are linked, then the October bar links to month=2026-10 only", () => {
    const links = drillLinks(november());

    expect(links.trend["2026-10"]).toBe("/jobs?month=2026-10");
    expect(links.trend["2026-11"]).toBe("/jobs?month=2026-11");
  });

  it("[L8] Given highlights top_job_type, top_payment_method, top_tech and best_month, when linked, then they open jobType, payment, tech, and the month only", () => {
    const links = drillLinks(november());

    expect(links.highlights.top_job_type).toBe(`/jobs?month=2026-11&jobType=${REKEY}`);
    expect(links.highlights.top_payment_method).toBe("/jobs?month=2026-11&payment=cash");
    expect(links.highlights.top_tech).toBe(`/jobs?month=2026-11&tech=${DANI}`);
    expect(links.highlights.best_month).toBe("/jobs?month=2026-11");
  });
});
