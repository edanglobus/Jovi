// B71 acceptance, phone side: the logic the History screen (months archive) and Month detail call.
// The API decides the months, their numbers and the settlement state; this only builds the
// routes, the words and the states.
// Spec: agent-os/specs/2026-12-15-0800-monthly-archive
import type { HistoryMonth, HistoryMonths } from "@jovi/shared";
import { describe, expect, it } from "vitest";
import {
  archiveMonthRow,
  archiveSections,
  archiveState,
  historyLinkRoute,
  historyLookBack,
  monthDetailBackRoute,
  monthDetailSubtitle,
  monthRoute,
} from "./archive";

const month = (parts: Partial<HistoryMonth> = {}): HistoryMonth => ({
  month: "2026-11",
  revenueCents: 1842000,
  jobsDone: 142,
  averageCents: 12972,
  businessProfitCents: 987000,
  earningsCents: null,
  settlement: "open",
  ...parts,
});

const answer = (parts: Partial<HistoryMonths> = {}): HistoryMonths => ({
  timeZone: "America/Chicago",
  scope: "business",
  years: [
    { year: 2026, revenueCents: 9492000, jobsDone: 747 },
    { year: 2025, revenueCents: 1210000, jobsDone: 96 },
  ],
  months: [
    month(),
    month({ month: "2026-10", revenueCents: 2015000, jobsDone: 151, settlement: "closed" }),
    month({ month: "2025-12", revenueCents: 1210000, jobsDone: 96, settlement: "closed" }),
  ],
  settleUp: { weekday: 5, nextOn: "2026-12-25" },
  ...parts,
});

describe("History screen", () => {
  it("given the Money tab, when History is pressed, then the History screen opens", () => {
    const route = historyLinkRoute();

    expect(route).toEqual({ pathname: "/history" });
  });

  it('given the months answer, when shown, then each year card reads "<year> · $<revenue> revenue · <jobs> jobs so far" and its months follow newest first', () => {
    const data = answer();

    const sections = archiveSections(data);

    expect(sections.map((s) => s.title)).toEqual([
      "2026 · $94,920 revenue · 747 jobs so far",
      "2025 · $12,100 revenue · 96 jobs so far",
    ]);
    expect(sections.map((s) => s.months.map((m) => m.month))).toEqual([
      ["2026-11", "2026-10"],
      ["2025-12"],
    ]);
  });

  it('given an owner\'s month, when shown, then the row reads "<Month>" and "$18,420 · profit $9,870 · 142 jobs"', () => {
    const owner = month();

    const row = archiveMonthRow(owner, "business");

    expect(row.title).toBe("November");
    expect(row.line).toBe("$18,420 · profit $9,870 · 142 jobs");
  });

  it("given a month with an imported job whose profit nobody knows, then it says so, never $0 (B856)", () => {
    const row = archiveMonthRow(month({ businessProfitCents: null }), "business");

    expect(row.line).toBe("$18,420 · profit not known · 142 jobs");
  });

  it("given a month with settlement open or closed, when shown, then the row shows the Open or Closed pill", () => {
    const open = month({ settlement: "open" });
    const closed = month({ settlement: "closed" });

    const rows = [archiveMonthRow(open, "business"), archiveMonthRow(closed, "business")];

    expect(rows.map((r) => [r.pill, r.pillLabel])).toEqual([
      ["open", "Open"],
      ["closed", "Closed"],
    ]);
  });

  it("given a month row, when pressed, then Month detail of that month opens, and Back returns to History", () => {
    const row = archiveMonthRow(month({ month: "2026-10" }), "business");

    const open = monthRoute(row.month);

    expect(open).toEqual({ pathname: "/history/[month]", params: { month: "2026-10" } });
    expect(monthDetailBackRoute()).toEqual({ pathname: "/history" });
  });

  it("given no month with a job, when the screen loads, then it shows the History Empty state", () => {
    const none = answer({
      years: [{ year: 2026, revenueCents: 0, jobsDone: 0 }],
      months: [month({ revenueCents: 0, jobsDone: 0, businessProfitCents: 0 })],
    });

    const state = archiveState({ isPending: false, data: none, errorCode: null, offline: false });

    expect(state).toBe("empty");
  });

  it("given the list fails or the phone is offline, when the screen loads, then it shows the Error (Try again) or Offline state from the design", () => {
    const failed = { isPending: false, data: undefined, errorCode: "internal", offline: false };
    const offline = { isPending: false, data: undefined, errorCode: null, offline: true };

    const states = [archiveState(failed), archiveState(offline)];

    expect(states).toEqual(["failed", "offline"]);
    expect(
      archiveState({ isPending: true, data: undefined, errorCode: null, offline: false }),
    ).toBe("loading");
    expect(
      archiveState({ isPending: false, data: answer(), errorCode: null, offline: false }),
    ).toBe("ready");
  });
});

describe("Month detail", () => {
  it('given a month with settlement open, when Month detail shows, then the subtitle reads "Settlement open. Export sends exactly what you see."', () => {
    const subtitle = monthDetailSubtitle("open");

    expect(subtitle).toBe("Settlement open. Export sends exactly what you see.");
  });

  it('given a month with settlement closed, when Month detail shows, then the subtitle reads "Settlement closed. Export sends exactly what you see."', () => {
    const subtitle = monthDetailSubtitle("closed");

    expect(subtitle).toBe("Settlement closed. Export sends exactly what you see.");
  });
});

describe("History permissions", () => {
  it('given a tech, when the History screen shows, then each month row shows "earned $X" and no profit', () => {
    const own = month({
      revenueCents: 500000,
      jobsDone: 12,
      businessProfitCents: null,
      earningsCents: 200000,
    });

    const row = archiveMonthRow(own, "own");

    expect(row.line).toContain("earned $2,000");
    expect(row.line).not.toMatch(/profit/i);
  });
});

// Spec: agent-os/specs/2026-12-23-1433-phone-money-v4 (B381)
describe("History in Look back (B381)", () => {
  it('Given an owner or a tech, then History reads "Past jobs, month by month" and opens the screen it opened before; a person in no business has no row', () => {
    const business = "0193b6a0-7c00-7000-8000-00000000000a";

    const rows = [["balance.view_all"], ["balance.view_own"]].map((actions) =>
      historyLookBack({ [business]: actions } as never),
    );

    for (const row of rows) {
      expect(row).toMatchObject({
        title: "History",
        line: "Past jobs, month by month",
        icon: "clock",
        href: historyLinkRoute(),
      });
    }
    expect(historyLookBack({})).toBeNull();
  });
});
