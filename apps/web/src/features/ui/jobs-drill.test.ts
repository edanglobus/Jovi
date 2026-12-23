// Spec: agent-os/specs/2026-12-18-2201-month-drilldown (This month links, B266). The URL shape
// shared by This month (makes the links) and the jobs page (reads them): /jobs?month=2026-11&payment=cash.
// Doors: `JobsDrill` = { month } plus at most one of payment, source, weekday, hour, tech, jobType;
// `jobsDrillHref(drill)` makes the href; `jobsDrillSearch(search)` reads a router search object and
// answers the drill, or null when it is wrong.
import { describe, expect, it } from "vitest";
import { jobsDrillHref, jobsDrillSearch } from "./jobs-drill";

const DANI = "0193b6a0-7c00-7000-8000-0000000000a3";
const TYPE = "0193b6a0-7c00-7000-8000-0000000000e1";

describe("jobs drill link", () => {
  it("[L1] Given month 2026-11 and payment cash, when the href is made, then it reads /jobs?month=2026-11&payment=cash", () => {
    const href = jobsDrillHref({ month: "2026-11", payment: "cash" });

    expect(href).toBe("/jobs?month=2026-11&payment=cash");
  });

  it("[L1] Given a month only, or each other value, when the href is made, then month comes first and the value after it", () => {
    expect(jobsDrillHref({ month: "2026-10" })).toBe("/jobs?month=2026-10");
    expect(jobsDrillHref({ month: "2026-11", source: "google" })).toBe(
      "/jobs?month=2026-11&source=google",
    );
    expect(jobsDrillHref({ month: "2026-11", weekday: 0 })).toBe("/jobs?month=2026-11&weekday=0");
    expect(jobsDrillHref({ month: "2026-11", hour: 9 })).toBe("/jobs?month=2026-11&hour=9");
    expect(jobsDrillHref({ month: "2026-11", tech: DANI })).toBe(
      `/jobs?month=2026-11&tech=${DANI}`,
    );
    expect(jobsDrillHref({ month: "2026-11", jobType: TYPE })).toBe(
      `/jobs?month=2026-11&jobType=${TYPE}`,
    );
  });

  it.each([
    [
      { month: "2026-11", payment: "cash" },
      { month: "2026-11", payment: "cash" },
    ],
    [
      { month: "2026-11", source: "yelp" },
      { month: "2026-11", source: "yelp" },
    ],
    [
      { month: "2026-11", weekday: 6 },
      { month: "2026-11", weekday: 6 },
    ],
    [
      { month: "2026-11", weekday: "0" },
      { month: "2026-11", weekday: 0 },
    ],
    [
      { month: "2026-11", hour: 23 },
      { month: "2026-11", hour: 23 },
    ],
    [
      { month: "2026-11", tech: DANI },
      { month: "2026-11", tech: DANI },
    ],
    [
      { month: "2026-11", jobType: TYPE },
      { month: "2026-11", jobType: TYPE },
    ],
    [{ month: "2026-11" }, { month: "2026-11" }],
  ])(
    "[L2] Given a search with month and one value (%j), when it is read, then the drill holds the month and that value",
    (search, drill) => {
      expect(jobsDrillSearch(search)).toEqual(drill);
    },
  );

  it.each([
    ["no month", { payment: "cash" }],
    ["a bad month", { month: "2026-13", payment: "cash" }],
    ["a month in words", { month: "november", payment: "cash" }],
    ["weekday 7", { month: "2026-11", weekday: 7 }],
    ["hour 24", { month: "2026-11", hour: 24 }],
    ["source tv", { month: "2026-11", source: "tv" }],
    ["a payment that is not one", { month: "2026-11", payment: "gold" }],
    ["a tech that is not a uuid", { month: "2026-11", tech: "dani" }],
    ["a job type that is not a uuid", { month: "2026-11", jobType: "rekey" }],
    ["two values", { month: "2026-11", payment: "cash", source: "google" }],
  ])("[L3] Given a search with %s, when it is read, then there is no drill", (_, search) => {
    expect(jobsDrillSearch(search)).toBeNull();
  });
});

// Spec: agent-os/specs/2026-12-19-1330-shared-is-uuid (B292): same behaviour with the shared `isUuid`.
describe("jobs drill uuid (B292)", () => {
  it('Given a jobs drill search with an uppercase v4 uuid as `tech`, when `jobsDrillSearch` reads it, then the drill keeps it; given `tech` "not-a-uuid", then the drill is null', () => {
    const upper = "3F2B8C4E-9A1D-4E6F-8B2A-5C7D9E0F1A2B";

    const kept = jobsDrillSearch({ month: "2026-11", tech: upper });
    const bad = jobsDrillSearch({ month: "2026-11", tech: "not-a-uuid" });

    expect(kept).toEqual({ month: "2026-11", tech: upper });
    expect(bad).toBeNull();
  });
});

// Spec: agent-os/specs/2026-12-23-1333-insights-got-away-jobs (B523).
describe("jobs drill of what got away (B523)", () => {
  it("Given a got away drill, when its link is made and read back, then it is the same drill", () => {
    const drill = { month: "2026-12", gotAway: true } as const;

    const href = jobsDrillHref(drill);
    const query = Object.fromEntries(new URL(href, "https://jovi.test").searchParams);

    expect(href).toBe("/jobs?month=2026-12&gotAway=true");
    // The router gives the boolean, a plain query the text.
    expect(jobsDrillSearch({ month: "2026-12", gotAway: true })).toEqual(drill);
    expect(jobsDrillSearch(query)).toEqual(drill);
  });

  it("Given `gotAway` with any value but true, or next to another value, when the URL is read, then there is no drill", () => {
    const month = "2026-12";
    const wrong = [false, "false", "", 1, "1", "yes", null].map((gotAway) => ({ month, gotAway }));

    const read = [...wrong, { month, gotAway: true, payment: "cash" }].map(jobsDrillSearch);

    expect(jobsDrillSearch({ month, gotAway: true })).not.toBeNull();
    expect(read).toEqual(read.map(() => null));
  });
});
