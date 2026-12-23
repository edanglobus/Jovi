// B236 acceptance, app side: My month has no goal ring card.
// Spec: agent-os/specs/2026-12-19-0200-remove-monthly-goal
import { describe, expect, it } from "vitest";
import { en } from "../../i18n/en";
import * as insights from "./insights";
import * as myMonth from "./my-month";

describe("remove monthly goal: My month", () => {
  it("given a tech's month, when My month shows, then no goal ring card shows, also on the new page", () => {
    expect("goalCard" in insights).toBe(false);
    expect("goalProgress" in insights).toBe(false);
    expect(typeof myMonth.myMonthPage).toBe("function");
    expect(Object.keys(myMonth).filter((name) => /goal/i.test(name))).toEqual([]);
  });

  it("given the app's text list, when it is read, then it has no goal ring keys", () => {
    const keys = Object.keys(en);

    for (const key of [
      "insights.monthlyGoal",
      "insights.goalRingLabel",
      "insights.goalRingWithJobs",
      "insights.moreJobs",
      "insights.oneMoreJob",
    ]) {
      expect(keys).not.toContain(key);
    }
  });
});
