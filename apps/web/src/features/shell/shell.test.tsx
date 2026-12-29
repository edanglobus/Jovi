// Spec: agent-os/specs/2026-12-14-2230-web-layout (Shell and sidebar, Built for change, Permissions).
// Design: design/components/15-web.png (WebSidebar), dashboard-dashboard-sidebar-collapsed.png,
// design/web/new-communication-and-system-web/system-not-found-404.png
import type { BusinessActions } from "@jovi/shared";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { renderToString } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { html } from "../../../test/react-tree";
import { t } from "../../i18n";
import {
  AppShell,
  ComingSoonPage,
  NAV_SECTIONS,
  type NavSection,
  NotFoundPage,
  toggleCollapsed,
  WebSidebar,
} from ".";

// These tests load no config, which says which look shows. The new one: src/features/shell/built-for-change.test.tsx.
vi.mock("../new-look", async (load) => ({
  ...(await load<object>()),
  useIsNewLook: () => false,
}));

const A = "0193b6a0-7c00-7000-8000-00000000000a";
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
// B344 (web shell v4) order: Settings sits at the bottom, after the list.
const LABELS = ["Today", "Calendar", "Jobs", "Money", "Insights", "Customers", "Team", "Settings"];

/** The shell reads its business card and footer with TanStack Query (B344). */
const withQueries = (node: ReactNode) => (
  <QueryClientProvider client={new QueryClient()}>{node}</QueryClientProvider>
);

const sidebar = (pathname: string, collapsed = false, businesses: BusinessActions = OWNER_ALL) =>
  renderToString(
    withQueries(
      <WebSidebar
        pathname={pathname}
        businesses={businesses}
        collapsed={collapsed}
        onToggle={() => undefined}
      />,
    ),
  );

/** Opening tags of the sidebar's links, in order. */
const links = (page: string) => [...page.matchAll(/<a\b[^>]*>/g)].map((match) => match[0]);
/** Text between tags (what shows on screen, not attributes). */
const shownText = (page: string) =>
  page
    .split(/<[^>]+>/)
    .map((part) => part.trim())
    .filter((part) => part !== "");
const toggle = (page: string) => page.match(/<button\b[^>]*aria-expanded="[^"]*"[^>]*>/)?.[0] ?? "";

describe("AppShell", () => {
  it("Given a signed-in owner, when any section page opens, then it shows the sidebar and the page in the content area", () => {
    for (const section of NAV_SECTIONS) {
      const page = renderToString(
        withQueries(
          <AppShell pathname={section.path} businesses={OWNER_ALL}>
            <ComingSoonPage section={section.key} />
          </AppShell>,
        ),
      );

      const main = page.match(/<main\b[^>]*>(.*)<\/main>/s)?.[1] ?? "";
      expect(page).toMatch(/<nav\b/);
      expect(main).toMatch(new RegExp(`<h1\\b[^>]*>${t(section.labelKey)}</h1>`));
      expect(main).not.toMatch(/<nav\b/);
    }
  });

  it('Given a section with no page built yet, when its item is opened, then it shows a page header with the section name and a "Coming soon" empty state', () => {
    const page = renderToString(<ComingSoonPage section="money" />);

    expect(page).toMatch(/<h1\b[^>]*>Money<\/h1>/);
    expect(page).toContain("Coming soon");
    expect(page).toContain("This page is on its way.");
    expect(page).toContain("<svg");
  });

  it('Given a URL that matches no page, when a signed-in owner opens it, then the 404 page shows inside the shell with "We can\'t find that page" and "Go to Dashboard"', () => {
    const page = renderToString(
      withQueries(
        <AppShell pathname="/no-such-page" businesses={OWNER_ALL}>
          <NotFoundPage />
        </AppShell>,
      ),
    );

    const main = page.match(/<main\b[^>]*>(.*)<\/main>/s)?.[1] ?? "";
    expect(page).toMatch(/<nav\b/);
    expect(main).toContain("404");
    expect(main).toContain(html("We can't find that page"));
    expect(main).toMatch(/<a\b[^>]*href="\/"[^>]*>(?:(?!<\/a>).)*Go to Dashboard/s);
    expect(page).not.toContain('aria-current="page"');
  });
});

describe("WebSidebar", () => {
  // Spec: agent-os/specs/2026-12-22-2350-logo-inside-the-apps.
  it("Given the sidebar, open or collapsed, then the app icon heads it", () => {
    for (const collapsed of [false, true]) {
      const page = renderToString(
        withQueries(
          <WebSidebar
            pathname="/"
            businesses={OWNER_ALL}
            collapsed={collapsed}
            onToggle={() => undefined}
          />,
        ),
      );

      expect(page.match(/<img\b[^>]*src="\/app-mark\.svg"/g)).toHaveLength(1);
    }
  });

  it("Given the sidebar, when it shows, then it lists the eight sections in order with an icon each", () => {
    const page = sidebar("/");

    const positions = LABELS.map((label) => page.indexOf(`>${label}<`));

    expect(positions.every((position) => position > 0)).toBe(true);
    expect([...positions].sort((a, b) => a - b)).toEqual(positions);
    expect((page.match(/<svg\b/g) ?? []).length).toBeGreaterThanOrEqual(8);
    expect(page).toMatch(/<nav\b/);
    // The business header is out of scope (no API yet): the app name shows once, in the logo.
    expect(page.split(`>${t("app.name")}<`)).toHaveLength(2);
  });

  it('Given the person is on /jobs, when the sidebar shows, then only Jobs is marked active (aria-current="page")', () => {
    const active = links(sidebar("/jobs")).filter((tag) => tag.includes('aria-current="page"'));

    expect(active).toHaveLength(1);
    expect(active[0]).toContain('href="/jobs"');
  });

  it("Given the person is on /, when the sidebar shows, then Today is active and no other item is", () => {
    const active = links(sidebar("/")).filter((tag) => tag.includes('aria-current="page"'));

    expect(active).toHaveLength(1);
    expect(active[0]).toContain('href="/"');
  });

  it("Given the open sidebar, when the toggle is pressed, then it collapses to icons only, the toggle says expand and aria-expanded is false", () => {
    const open = sidebar("/", false);

    const collapsed = sidebar("/", toggleCollapsed(false));

    expect(toggle(open)).toContain('aria-expanded="true"');
    expect(toggle(open)).toMatch(/aria-label="[^"]*[Cc]ollapse[^"]*"/);
    expect(toggle(collapsed)).toContain('aria-expanded="false"');
    expect(toggle(collapsed)).toMatch(/aria-label="[^"]*[Ee]xpand[^"]*"/);
    expect(shownText(collapsed).filter((word) => LABELS.includes(word))).toEqual([]);
  });

  it("Given the collapsed sidebar, when it shows, then every item still has its name for screen readers, and not the browser's own slow tooltip (ours: @jovi/ui Tooltip)", () => {
    const tags = links(sidebar("/", true));

    for (const label of LABELS) {
      const item = tags.find((tag) => tag.includes(`aria-label="${label}"`));
      expect(item, label).toBeDefined();
      expect(item).not.toContain("title=");
    }
  });

  it("Given the collapsed sidebar, when the toggle is pressed again, then the labels show again", () => {
    const openAgain = sidebar("/", toggleCollapsed(true));

    expect(shownText(openAgain).filter((word) => LABELS.includes(word))).toEqual(LABELS);
    expect(toggle(openAgain)).toContain('aria-expanded="true"');
  });

  it("Given NAV_SECTIONS, when a section is added to the list, then it shows in the sidebar with no other change", () => {
    const added = {
      key: "inventory",
      path: "/inventory",
      icon: "list",
      labelKey: "comingSoon.title",
      place: "list",
      action: "job.view_all",
    } as unknown as NavSection;

    const page = renderToString(
      withQueries(
        <WebSidebar
          pathname="/inventory"
          businesses={OWNER_ALL}
          collapsed={false}
          onToggle={() => undefined}
          sections={[...NAV_SECTIONS, added]}
        />,
      ),
    );

    const active = links(page).filter((tag) => tag.includes('aria-current="page"'));
    expect(page).toContain(`>${t("comingSoon.title")}<`);
    expect(active).toHaveLength(1);
    expect(active[0]).toContain('href="/inventory"');
  });

  it("Given an owner whose businesses give every section's action, when the sidebar shows, then all eight sections show", () => {
    const page = sidebar("/");

    expect(shownText(page).filter((word) => LABELS.includes(word))).toEqual(LABELS);
  });

  it("Given a person without team.manage and business.manage in any business, when the sidebar shows, then Team and Settings are hidden", () => {
    const businesses = {
      [A]: ["job.view_all", "customer.view", "balance.view_all", "analytics.view_all"],
    } as const satisfies BusinessActions;

    const page = sidebar("/", false, businesses);

    expect(shownText(page).filter((word) => LABELS.includes(word))).toEqual(LABELS.slice(0, 6));
    expect(LABELS.slice(0, 6)).not.toContain("Team");
    expect(page).not.toContain('href="/team"');
    expect(page).not.toContain('href="/settings"');
  });
});
