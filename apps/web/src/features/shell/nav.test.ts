// Spec: agent-os/specs/2026-12-14-2230-web-layout (Shell and sidebar, Permissions).
import type { BusinessActions } from "@jovi/shared";
import { describe, expect, it } from "vitest";
import { t } from "../../i18n";
import { activeSection, NAV_SECTIONS, toggleCollapsed, visibleSections } from ".";

const A = "0193b6a0-7c00-7000-8000-00000000000a";
const B = "0193b6a0-7c00-7000-8000-00000000000b";
const OWNER_ALL = {
  [A]: [
    "job.view_all",
    "customer.view",
    "balance.view_all",
    "analytics.view_all",
    "team.manage",
    "business.manage",
  ],
} as const satisfies BusinessActions;

describe("NAV_SECTIONS", () => {
  it("Given the sidebar, when it shows, then it lists Dashboard, Calendar, Jobs, Customers, Money, Insights, Team and Settings in that order, in three groups", () => {
    const labels = NAV_SECTIONS.map((section) => t(section.labelKey));
    const groups = NAV_SECTIONS.map((section) => section.group);

    expect(labels).toEqual([
      "Dashboard",
      "Calendar",
      "Jobs",
      "Customers",
      "Money",
      "Insights",
      "Team",
      "Settings",
    ]);
    expect(NAV_SECTIONS.map((section) => section.path)).toEqual([
      "/",
      "/calendar",
      "/jobs",
      "/customers",
      "/money",
      "/insights",
      "/team",
      "/settings",
    ]);
    const [g1, , , , g2, , g3] = groups;
    expect(new Set(groups).size).toBe(3);
    expect(groups).toEqual([g1, g1, g1, g1, g2, g2, g3, g3]);
  });

  it("Given NAV_SECTIONS, then each section is shown by an action, not a role", () => {
    const actions = Object.fromEntries(
      NAV_SECTIONS.map((section) => [section.key, section.action]),
    );

    expect(actions).toEqual({
      dashboard: "job.view_all",
      calendar: "job.view_all",
      jobs: "job.view_all",
      customers: "customer.view",
      money: "balance.view_all",
      insights: "analytics.view_all",
      team: "team.manage",
      settings: "business.manage",
    });
  });
});

describe("activeSection", () => {
  it("Given the person is on /jobs, when the sidebar shows, then only Jobs is marked active", () => {
    expect(activeSection("/jobs")).toBe("jobs");
    expect(activeSection("/jobs/0193b6a0")).toBe("jobs");
  });

  it("Given the person is on /, when the sidebar shows, then Dashboard is active and no other item is", () => {
    expect(activeSection("/")).toBe("dashboard");
    expect(activeSection("/no-such-page")).toBeNull();
  });
});

describe("toggleCollapsed", () => {
  it("Given the open sidebar, when the toggle is pressed, then it collapses; pressed again, it opens", () => {
    const collapsed = toggleCollapsed(false);

    const openAgain = toggleCollapsed(collapsed);

    expect(collapsed).toBe(true);
    expect(openAgain).toBe(false);
  });
});

describe("visibleSections", () => {
  it("Given an owner whose businesses give every section's action, when the sidebar shows, then all eight sections show", () => {
    const sections = visibleSections(OWNER_ALL);

    expect(sections.map((section) => section.key)).toEqual(NAV_SECTIONS.map((s) => s.key));
    expect(sections).toHaveLength(8);
  });

  it("Given a person without team.manage and business.manage in any business, when the sidebar shows, then Team and Settings are hidden", () => {
    const businesses = {
      [A]: ["job.view_all", "customer.view", "balance.view_all"],
      [B]: ["job.view_all", "analytics.view_all"],
    } as const satisfies BusinessActions;

    const keys = visibleSections(businesses).map((section) => section.key);

    expect(keys).toEqual(["dashboard", "calendar", "jobs", "customers", "money", "insights"]);
  });

  it("Given an action in only one of two businesses, when the sidebar shows, then that section shows (any business gives it)", () => {
    const businesses = {
      [A]: ["job.view_all"],
      [B]: ["job.view_all", "team.manage"],
    } as const satisfies BusinessActions;

    const keys = visibleSections(businesses).map((section) => section.key);

    expect(keys).toEqual(["dashboard", "calendar", "jobs", "team"]);
  });
});

// Spec: agent-os/specs/2026-12-15-1050-compare-months (This month chips).
describe("activeSection compare months", () => {
  it("Given `/insights/compare`, when the sidebar shows, then Insights is marked", () => {
    const pathname = "/insights/compare";

    const active = activeSection(pathname);

    expect(active).toBe("insights");
  });
});
