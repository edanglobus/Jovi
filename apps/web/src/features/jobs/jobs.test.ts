// Spec: agent-os/specs/2026-12-15-0030-web-jobs-table (Quick views and filters, Search, States).
// The page's pure logic in node: filters to the search body, date presets in the business time
// zone, when a filter counts as on, and which state the page shows.
import { describe, expect, it } from "vitest";
import {
  DATE_PRESETS,
  dateRange,
  filtersOn,
  jobsState,
  NO_FILTERS,
  searchBody,
  withDate,
  withPayment,
  withStatus,
  withTech,
  withView,
} from "./jobs";

const A = "0193b6a0-7c00-7000-8000-00000000000a";
const DANI = "0193b6a0-7c00-7000-8000-0000000000a2";
const CHICAGO = "America/Chicago";
// 11 PM Monday 2026-12-14 in Chicago, already Tuesday in UTC: presets follow Chicago.
const LATE_MONDAY = new Date("2026-12-15T05:00:00Z");
const TUESDAY_NOON = new Date("2026-12-15T18:00:00Z");

const view = (parts: { isPending?: boolean; hasData?: boolean; errorCode?: string | null }) => ({
  isPending: false,
  hasData: true,
  isEmpty: false,
  errorCode: null,
  online: true,
  ...parts,
});

const statusesSent = (filters: typeof NO_FILTERS) =>
  searchBody({
    businessId: A,
    filters,
    q: undefined,
    cursor: undefined,
    now: TUESDAY_NOON,
    timeZone: CHICAGO,
  }).statuses;

describe("searchBody", () => {
  it("Given no filters, when the body is made, then it has only businessId, limit 25 and withUnpaid", () => {
    const body = searchBody({
      businessId: A,
      filters: NO_FILTERS,
      q: undefined,
      cursor: undefined,
      now: TUESDAY_NOON,
      timeZone: CHICAGO,
    });

    expect(body).toEqual({ businessId: A, limit: 25, withUnpaid: true });
  });

  it("Given a Status choice, tech, payment, date, search and cursor, when the body is made, then every part is in it", () => {
    let filters = withStatus(NO_FILTERS, "open");
    filters = withTech(filters, DANI);
    filters = withPayment(filters, "cash");
    filters = withDate(filters, "this_week");

    const body = searchBody({
      businessId: A,
      filters,
      q: "Belmont",
      cursor: "c2",
      now: TUESDAY_NOON,
      timeZone: CHICAGO,
    });

    expect(body).toEqual({
      businessId: A,
      limit: 25,
      withUnpaid: true,
      cursor: "c2",
      q: "Belmont",
      statuses: ["new", "offered", "accepted", "on_the_way", "arrived"],
      techIds: [DANI],
      paymentMethods: ["cash"],
      from: "2026-12-14T06:00:00.000Z",
      to: "2026-12-21T06:00:00.000Z",
    });
  });

  it("Given a quick view, when the body is made, then its statuses are sent and picking a Status drops the view", () => {
    const canceled = withView(NO_FILTERS, "canceled");
    const done = withStatus(canceled, "done");

    expect(statusesSent(canceled)).toEqual(["canceled"]);
    expect(done.view).toBeNull();
    expect(withStatus(done, "done")).toMatchObject({ view: "all", status: null });
  });
});

describe("dateRange", () => {
  it("Given the presets, then they are Last 7 days (B345), This week, This month and Last month (no Today)", () => {
    expect(DATE_PRESETS).toEqual(["last_7_days", "this_week", "this_month", "last_month"]);
  });

  it("Given 11 PM Monday in Chicago (Tuesday in UTC), when This week is asked, then it is Chicago's week from Monday Dec 14", () => {
    expect(dateRange("this_week", LATE_MONDAY, CHICAGO)).toEqual({
      from: "2026-12-14T06:00:00.000Z",
      to: "2026-12-21T06:00:00.000Z",
    });
  });

  it("Given 7 PM Nov 30 in Chicago (Dec 1 in UTC), when This month is asked, then it is November in Chicago", () => {
    expect(dateRange("this_month", new Date("2026-12-01T01:00:00Z"), CHICAGO)).toEqual({
      from: "2026-11-01T05:00:00.000Z",
      to: "2026-12-01T06:00:00.000Z",
    });
  });

  it("Given Dec 15 in Chicago, when Last month is asked, then it is November with its DST change", () => {
    expect(dateRange("last_month", TUESDAY_NOON, CHICAGO)).toEqual({
      from: "2026-11-01T05:00:00.000Z",
      to: "2026-12-01T06:00:00.000Z",
    });
  });

  it("Given the same instant in another business time zone, when This month is asked, then its midnights follow that zone", () => {
    expect(dateRange("this_month", TUESDAY_NOON, "America/New_York")).toEqual({
      from: "2026-12-01T05:00:00.000Z",
      to: "2027-01-01T05:00:00.000Z",
    });
  });
});

describe("filtersOn", () => {
  it("Given no filter and an empty or one character search, then nothing is on (that search is never sent)", () => {
    expect(filtersOn(NO_FILTERS, "")).toBe(false);
    expect(filtersOn(NO_FILTERS, " a ")).toBe(false);
  });

  it("Given a sent search or any filter, then a filter is on", () => {
    expect(filtersOn(NO_FILTERS, "ab")).toBe(true);
    expect(filtersOn(withView(NO_FILTERS, "canceled"), "")).toBe(true);
    expect(filtersOn(withDate(NO_FILTERS, "this_month"), "")).toBe(true);
    expect(filtersOn(withTech(NO_FILTERS, DANI), "")).toBe(true);
    expect(filtersOn(withPayment(NO_FILTERS, "zelle"), "")).toBe(true);
  });
});

describe("jobsState", () => {
  it("Given the business time zone is still loading, then the page shows loading even with nothing asked", () => {
    expect(jobsState(view({ isPending: true, hasData: false }), "loading")).toBe("loading");
  });

  it("Given the business time zone failed, then the page shows the error state", () => {
    expect(jobsState(view({ isPending: true, hasData: false }), "failed")).toBe("error");
  });

  it("Given a held list and a failed reload, then stale; given 403 or 404, then error", () => {
    expect(jobsState(view({ errorCode: "internal" }))).toBe("stale");
    expect(jobsState(view({ errorCode: "permission_denied" }))).toBe("error");
    expect(jobsState(view({ errorCode: "not_found" }))).toBe("error");
  });

  it("Given a list answered, then ready", () => {
    expect(jobsState(view({}))).toBe("ready");
  });
});
