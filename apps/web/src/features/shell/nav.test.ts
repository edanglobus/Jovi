// Spec: agent-os/specs/2026-12-14-2230-web-layout (Shell and sidebar, Permissions).
import type { BusinessActions } from "@jovi/shared";
import { describe, expect, it } from "vitest";
import { t } from "../../i18n";
import { activeSection, menuPath, NAV_SECTIONS, toggleCollapsed, visibleSections } from ".";
import { groupedSections, tabSections } from "./nav";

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
/** A section's key by its path (the B344 rename of Dashboard may change the key). */
const keyOf = (path: string) => NAV_SECTIONS.find((section) => section.path === path)?.key;

// Spec: agent-os/specs/2026-12-22-0800-web-shell-v4 (Shell sections) replaces the B99 order and
// groups: Today first, Money and Insights before Customers, Settings at the bottom.
describe("NAV_SECTIONS", () => {
  it("Given the sidebar, when it shows, then it lists Today, Calendar, Jobs, Money, Insights, Customers and Team in that order, and Settings at the bottom", () => {
    const labels = NAV_SECTIONS.map((section) => t(section.labelKey));
    const places = NAV_SECTIONS.map((section) => (section as { place?: string }).place);

    expect(labels).toEqual([
      "Today",
      "Calendar",
      "Jobs",
      "Money",
      "Insights",
      "Customers",
      "Team",
      "Settings",
    ]);
    expect(places.slice(0, 7).every((place) => place !== "bottom")).toBe(true);
    expect(places[7]).toBe("bottom");
    expect(NAV_SECTIONS.some((section) => "group" in section)).toBe(false);
  });

  it("Given each section, then it keeps its path and action: Today `/` and Calendar and Jobs `job.view_all`, Money `balance.view_all`, Insights `analytics.view_all`, Customers `customer.view`, Team `team.manage`, Settings `business.manage`", () => {
    const shown = NAV_SECTIONS.map((section) => [
      t(section.labelKey),
      section.path,
      section.action,
    ]);

    expect(shown).toEqual([
      ["Today", "/", "job.view_all"],
      ["Calendar", "/calendar", "job.view_all"],
      ["Jobs", "/jobs", "job.view_all"],
      ["Money", "/money", "balance.view_all"],
      ["Insights", "/insights", "analytics.view_all"],
      ["Customers", "/customers", "customer.view"],
      ["Team", "/team", "team.manage"],
      ["Settings", "/settings", "business.manage"],
    ]);
  });
});

describe("activeSection", () => {
  it("Given the person is on /jobs, when the sidebar shows, then only Jobs is marked active", () => {
    expect(activeSection("/jobs")).toBe("jobs");
    expect(activeSection("/jobs/0193b6a0")).toBe("jobs");
  });

  it("Given the person is on /, when the sidebar shows, then Today is active and no other item is", () => {
    expect(activeSection("/")).toBe(keyOf("/"));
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

    expect(keys).toEqual(
      ["/", "/calendar", "/jobs", "/money", "/insights", "/customers"].map(keyOf),
    );
  });

  it("Given an action in only one of two businesses, when the sidebar shows, then that section shows (any business gives it)", () => {
    const businesses = {
      [A]: ["job.view_all"],
      [B]: ["job.view_all", "team.manage"],
    } as const satisfies BusinessActions;

    const keys = visibleSections(businesses).map((section) => section.key);

    expect(keys).toEqual(["/", "/calendar", "/jobs", "/team"].map(keyOf));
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

// Spec: agent-os/specs/2026-12-27-0140-web-getting-around (Breadcrumbs).
describe("menuPath", () => {
  it("Given History opened from Money, then the menu is on Money; opened from Insights, on Insights", () => {
    const section = (search: Record<string, unknown>) =>
      activeSection(menuPath("/insights/history", search));

    expect(section({ from: "money" })).toBe("money");
    expect(section({ from: "money", year: 2025 })).toBe("money");
    expect(section({})).toBe("insights");
    expect(section({ from: "/log-in" })).toBe("insights");
  });

  it("Given another page, then `from` changes nothing", () => {
    expect(menuPath("/insights", { from: "money" })).toBe("/insights");
    expect(menuPath("/jobs", {})).toBe("/jobs");
  });
});

// Spec: agent-os/specs/2026-12-28-1400-servlex-look ("Getting around the web", B950)
describe("the menu of the new look", () => {
  const keys = (businesses: BusinessActions) =>
    groupedSections(visibleSections(businesses)).map((group) => group.map(({ key }) => key));

  it("Given an owner, then the pages stand in three groups and Settings in none", () => {
    expect(keys(OWNER_ALL)).toEqual([
      ["today", "calendar", "jobs", "customers"],
      ["money", "insights"],
      ["team"],
    ]);
  });

  it("Given a person who may see jobs alone, then a group with no page is left out", () => {
    const groups = keys({ [A]: ["job.view_all"] });
    expect(groups.every((group) => group.length > 0)).toBe(true);
    expect(groups.flat()).not.toContain("money");
  });

  it("Given a phone's bar, then it has Today, Jobs and Money, and only those the person may open", () => {
    expect(tabSections(OWNER_ALL).map(({ key }) => key)).toEqual(["today", "jobs", "money"]);
    expect(tabSections({ [A]: ["job.view_all"] }).map(({ key }) => key)).toEqual(["today", "jobs"]);
  });
});
