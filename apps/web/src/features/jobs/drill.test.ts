// Spec: agent-os/specs/2026-12-18-2201-month-drilldown (Jobs list, B266). The pure part of a drill
// on the jobs page: the search body parts and the chip words.
// Doors: `drillBody(drill, timeZone)` answers the search body parts; `searchBody({..., drill})`
// adds them to the page's own filters; `drillChip(drill, names)` words the chip, `names` being
// { techs: {id, name}[], jobTypes: {id, name}[] } the page knows.
import { cancelKinds } from "@jovi/shared";
import { describe, expect, it } from "vitest";
import { drillBody, drillChip } from "./drill";
import { NO_FILTERS, searchBody, withTech, withView } from "./jobs";

const A = "0193b6a0-7c00-7000-8000-00000000000a";
const DANI = "0193b6a0-7c00-7000-8000-0000000000a3";
const REKEY = "0193b6a0-7c00-7000-8000-0000000000e1";
const CHICAGO = "America/Chicago";
// Nov 1 2026 00:00 Chicago is still CDT (UTC-5); Dec 1 00:00 is CST (UTC-6).
const NOVEMBER = { doneFrom: "2026-11-01T05:00:00.000Z", doneTo: "2026-12-01T06:00:00.000Z" };
const NOW = new Date("2026-12-15T18:00:00Z");
const known = { techs: [{ id: DANI, name: "Dani" }], jobTypes: [{ id: REKEY, name: "Rekey" }] };

describe("drill search body", () => {
  it("[J1] Given drill payment cash in 2026-11 and business zone America/Chicago, when the search body is made, then it has paymentMethods [cash] and doneFrom, doneTo of November in Chicago, and no from or to", () => {
    const body = drillBody({ month: "2026-11", payment: "cash" }, CHICAGO);

    expect(body).toEqual({ paymentMethods: ["cash"], ...NOVEMBER });
    expect("from" in body || "to" in body).toBe(false);
  });

  it.each([
    ["a source", { month: "2026-11", source: "google" as const }, { leadSources: ["google"] }],
    ["a weekday", { month: "2026-11", weekday: 6 }, { weekdays: [6] }],
    ["a Sunday", { month: "2026-11", weekday: 0 }, { weekdays: [0] }],
    ["an hour", { month: "2026-11", hour: 9 }, { hours: [9] }],
    ["midnight", { month: "2026-11", hour: 0 }, { hours: [0] }],
    ["a tech", { month: "2026-11", tech: DANI }, { techIds: [DANI] }],
    ["a job type", { month: "2026-11", jobType: REKEY }, { jobTypeIds: [REKEY] }],
    ["a month only", { month: "2026-11" }, {}],
  ])(
    "[J2] Given %s drill, when the body is made, then it has the value and the done range",
    (_, drill, parts) => {
      const body = drillBody(drill, CHICAGO);

      expect(body).toEqual({ ...parts, ...NOVEMBER });
    },
  );

  it("[J3] Given a drill and the Canceled view or a picked tech, when the body is made, then both are sent (all must match)", () => {
    const canceled = searchBody({
      businessId: A,
      filters: withView(NO_FILTERS, "canceled"),
      q: undefined,
      cursor: undefined,
      now: NOW,
      timeZone: CHICAGO,
      drill: { month: "2026-11", payment: "cash" },
    });
    const picked = searchBody({
      businessId: A,
      filters: withTech(NO_FILTERS, DANI),
      q: undefined,
      cursor: undefined,
      now: NOW,
      timeZone: CHICAGO,
      drill: { month: "2026-11", source: "yelp" },
    });

    expect(canceled).toMatchObject({
      statuses: ["canceled"],
      paymentMethods: ["cash"],
      ...NOVEMBER,
    });
    expect(picked).toMatchObject({ techIds: [DANI], leadSources: ["yelp"], ...NOVEMBER });
  });

  it("[J3] Given no drill, when the body is made, then no done range or new filter is sent", () => {
    const body = searchBody({
      businessId: A,
      filters: NO_FILTERS,
      q: undefined,
      cursor: undefined,
      now: NOW,
      timeZone: CHICAGO,
    });

    for (const key of ["doneFrom", "doneTo", "leadSources", "weekdays", "hours"]) {
      expect(key in body).toBe(false);
    }
  });
});

describe("drill chip words", () => {
  it.each([
    [{ month: "2026-11", payment: "cash" as const }, "Cash · November 2026"],
    [{ month: "2026-11", source: "google" as const }, "Google · November 2026"],
    [{ month: "2026-11", weekday: 6 }, "Saturday · November 2026"],
    [{ month: "2026-11", weekday: 0 }, "Sunday · November 2026"],
    [{ month: "2026-11", hour: 9 }, "9 to 10 AM · November 2026"],
    [{ month: "2026-11", tech: DANI }, "Dani · November 2026"],
    [{ month: "2026-11", jobType: REKEY }, "Rekey · November 2026"],
    [{ month: "2026-11" }, "Done in November 2026"],
  ])("[J4] Given each drill (%j), when the chip is worded, then it reads %s", (drill, words) => {
    expect(drillChip(drill, known)).toBe(words);
  });

  it("[J5] Given a tech or job type the page does not know, when the chip is worded, then it reads Technician or Job type", () => {
    const none = { techs: [], jobTypes: [] };

    expect(drillChip({ month: "2026-11", tech: DANI }, none)).toBe("Technician · November 2026");
    expect(drillChip({ month: "2026-11", jobType: REKEY }, none)).toBe("Job type · November 2026");
  });
});

// Spec: agent-os/specs/2026-12-23-1333-insights-got-away-jobs (B523).
describe("what got away drill (B523)", () => {
  const gotAway = { month: "2026-11", gotAway: true } as const;

  it("Given a got away drill, when the search body is made, then `cancelKinds` has every reason but `made_by_mistake`", () => {
    const body = drillBody(gotAway, CHICAGO);

    expect(body.cancelKinds).toHaveLength(cancelKinds.length - 1);
    expect(new Set([...(body.cancelKinds ?? []), "made_by_mistake"])).toEqual(new Set(cancelKinds));
  });

  it("Given a got away drill for November 2026 in America/Chicago, when the search body is made, then `canceledFrom` is 2026-11-01T05:00:00.000Z and `canceledTo` is 2026-12-01T06:00:00.000Z (the clock changes in between)", () => {
    const body = drillBody(gotAway, CHICAGO);

    expect(body).toMatchObject({
      canceledFrom: "2026-11-01T05:00:00.000Z",
      canceledTo: "2026-12-01T06:00:00.000Z",
    });
  });

  it("Given a got away drill, when the search body is made, then it has no `doneFrom`, `doneTo`, `from` or `to`", () => {
    const body = drillBody(gotAway, CHICAGO);

    for (const key of ["doneFrom", "doneTo", "from", "to"]) expect(key in body, key).toBe(false);
  });

  it("Given any other drill, when the search body is made, then it has no cancel filter", () => {
    const others = [
      { month: "2026-11" },
      { month: "2026-11", payment: "cash" as const },
      { month: "2026-11", tech: DANI },
    ];

    const keys = others.flatMap((drill) => Object.keys(drillBody(drill, CHICAGO)));

    expect("cancelKinds" in drillBody(gotAway, CHICAGO)).toBe(true);
    expect(keys.filter((key) => key.startsWith("cancel"))).toEqual([]);
  });

  it('Given a got away drill, when the chip is worded, then it reads "What got away · December 2026"', () => {
    expect(drillChip({ month: "2026-12", gotAway: true }, known)).toBe(
      "What got away · December 2026",
    );
  });
});
