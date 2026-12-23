// Spec: agent-os/specs/2026-12-23-2125-phone-my-month (B462), "My week". Assumed door of my-week.ts:
//   myWeekPage({ read, day }): read { data, errorCode, isPending }; day: the one asked, or null. It gives
//     { week { label, previous, next }, body }; previous and next are the day to ask, null for no arrow
//     body by `kind`: loading { text }, refused { text }, failed { text, retry }, or
//     week { stale, earned { topic, title, line, columns { id, label, title, top, bars { size }[] }[] },
//       days { title, amount, rows { title, line, amount }[] }[] }
import type { OwnWeek } from "@jovi/shared";
import { describe, expect, it } from "vitest";
import { week } from "./fake-own-pay";
import { myWeekPage } from "./my-week";

const pageOf = (data: OwnWeek) =>
  myWeekPage({ read: { data, errorCode: null, isPending: false }, day: data.from });
function cards(data: OwnWeek) {
  const { body } = pageOf(data);
  if (body.kind !== "week") throw new Error(`the page is ${body.kind}`);
  return body;
}

describe("the days", () => {
  it("Given the week of December 14, then the days with jobs show newest first with the API's amounts, to the cent", () => {
    const { earned, days } = cards(week());

    expect(earned).toMatchObject({ topic: "You earned", title: "$790.65" });
    expect(days.map(({ title, amount }) => [title, amount])).toEqual([
      ["Saturday 19", "$161.00"],
      ["Friday 18", "$257.25"],
      ["Thursday 17", "$64.75"],
      ["Wednesday 16", "$133.35"],
      ["Tuesday 15", "$64.05"],
      ["Monday 14", "$110.25"],
    ]);
    expect(days[0]?.rows.map(({ title, amount }) => [title, amount])).toEqual([
      ["Car key", "$71.75"],
      ["Lockout", "$47.25"],
      ["Lockout", "$42.00"],
    ]);
    // Seven bars, Monday first, each with its words; the best day is the blue one.
    expect(earned.columns.map(({ label }) => label).join("")).toBe("MTWTFSS");
    expect(earned.columns.findIndex(({ top }) => top)).toBe(4);
    expect(earned.columns[4]?.title).toMatch(/Friday.*\$257/);
  });

  it('Given a job with parts and one without, then the lines say "$260.00 less $55.00 parts, your 35%" and "$135.00, your 35%"', () => {
    const [saturday] = cards(week()).days;

    expect(saturday?.rows.slice(0, 2).map(({ line }) => line)).toEqual([
      "$260.00 less $55.00 parts, your 35%",
      "$135.00, your 35%",
    ]);
  });
});

describe("against the week before", () => {
  it("Given $13 less, under $1 apart, a running week or no `before`, then the line says what `shape.md` says for each", () => {
    const weekBefore = (earningsCents: number) => ({
      from: "2026-12-07",
      through: "2026-12-13",
      earningsCents,
      jobsDone: 11,
    });
    const lineOf = (parts: Partial<OwnWeek>) => cards(week(parts)).earned.line;

    const lines = [
      lineOf({}),
      lineOf({ before: weekBefore(79065 - 2000) }),
      lineOf({ before: weekBefore(79065 + 99) }),
      lineOf({ isRunning: true, through: "2026-12-19" }),
      lineOf({ isRunning: true, through: "2026-12-19", before: weekBefore(79065 - 99) }),
      lineOf({ before: null }),
    ];

    expect(lines).toEqual([
      "12 jobs, $13 less than the week before",
      "12 jobs, $20 more than the week before",
      "12 jobs, about the same as the week before",
      "12 jobs, $13 less than the same days the week before",
      "12 jobs, about the same as the same days the week before",
      "12 jobs",
    ]);
  });
});

describe("the arrows", () => {
  it("Given the arrows, then the week asked is 7 days away, also over a new year, and there is no next in the running week", () => {
    const moved = (from: string, to: string, isRunning = false) =>
      pageOf(week({ from, to, through: to, isRunning })).week;

    expect(moved("2026-12-14", "2026-12-20")).toEqual({
      label: "Dec 14 to 20",
      previous: "2026-12-07",
      next: "2026-12-21",
    });
    expect(moved("2026-12-28", "2027-01-03")).toEqual({
      label: "Dec 28 to Jan 3",
      previous: "2026-12-21",
      next: "2027-01-04",
    });
    expect(moved("2027-01-04", "2027-01-10", true)).toMatchObject({
      previous: "2026-12-28",
      next: null,
    });
  });
});

describe("states", () => {
  it('Given a week with no job done, then "$0" and no day cards show', () => {
    const empty = week({
      earningsCents: 0,
      jobsDone: 0,
      before: null,
      bestDay: null,
      days: week().days.map(({ day }) => ({ day, earningsCents: 0, jobs: [] })),
    });

    const { earned, days } = cards(empty);

    expect(earned.title).toMatch(/^\$0(\.00)?$/);
    expect(earned.line).toMatch(/^No finished jobs/);
    expect(days).toEqual([]);
  });

  it("Given loading, offline or failed with nothing read, then My week has the words, with Try again for the last two; a week already read stays, with a line over it", () => {
    const body = (errorCode: string | null, data?: OwnWeek) =>
      myWeekPage({
        read: { data, errorCode, isPending: data === undefined && errorCode === null },
        day: null,
      }).body;

    const [loading, offline, failed] = [null, "service_unavailable", "internal_error"].map((code) =>
      body(code),
    );
    const data = week();
    const kept = body("service_unavailable", data);

    expect(loading).toEqual({ kind: "loading", text: expect.stringMatching(/\w/) });
    expect(offline).toMatchObject({ kind: "failed", retry: "Try again" });
    expect(failed).toMatchObject({ kind: "failed", retry: "Try again" });
    expect(offline).not.toEqual(failed);
    expect(kept).toEqual({ ...cards(data), stale: expect.stringMatching(/offline|connection/i) });
  });
});
