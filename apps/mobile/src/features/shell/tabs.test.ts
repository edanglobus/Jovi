// Spec: agent-os/specs/2026-12-23-0038-phone-shell-v4 (Tabs in the app)
import { describe, expect, it } from "vitest";
import { APP_TABS, barTabs, TAB_ROUTES } from "./tabs";

describe("tabs", () => {
  it("Given an owner or a tech, when the tabs show, then they are Today, Jobs, Money and Me, each with its icon (one list, no role input)", () => {
    expect(APP_TABS).toEqual([
      { id: "today", icon: "home" },
      { id: "jobs", icon: "briefcase" },
      { id: "money", icon: "wallet" },
      { id: "me", icon: "user" },
    ]);
  });

  // Spec: agent-os/specs/2027-01-02-0000-iphone-test-notes (B997)
  it.each([
    ["who sees the calendar", { hasCalendar: true, hasSchedule: true }, "calendar"],
    ["a tech", { hasCalendar: false, hasSchedule: true }, "my-schedule"],
  ])("Given %s, then the new bar is Today, Jobs, their week and More", (_, access, week) => {
    const ids = barTabs(access).map(({ id }) => id);
    expect(ids).toEqual(["today", "jobs", week, "more"]);
  });

  it("Given neither, then the new bar has no week; every page on it is a route, but for More", () => {
    const ids: string[] = barTabs({ hasCalendar: false, hasSchedule: false }).map(({ id }) => id);
    expect(ids).toEqual(["today", "jobs", "more"]);
    expect(TAB_ROUTES).toEqual(expect.arrayContaining(ids.filter((id) => id !== "more")));
  });
});
