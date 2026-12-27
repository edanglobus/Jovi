// Spec: agent-os/specs/2026-12-14-2230-web-layout (Shell and sidebar). The eight section pages
// hang on one pathless shell layout route; /log-in stays a bare page under the root.
import { createMemoryHistory, createRouter } from "@tanstack/react-router";
import { describe, expect, it } from "vitest";
import { firstPaint } from "../test/first-paint.fake";
import { isLazy, pageOf } from "../test/section-pages";
import { NotFoundPage, ShellLayout } from "./features/shell";
import { router, routeTree } from "./router";

type RouteNode = { id: string; parentRoute?: RouteNode; options: Record<string, unknown> };
const byPath = router.routesByPath as unknown as Record<string, RouteNode | undefined>;
const SECTION_PATHS = [
  "/",
  "/calendar",
  "/jobs",
  "/customers",
  "/money",
  "/insights",
  "/team",
  "/settings",
];

describe("router", () => {
  it("Given a signed-in owner, when any section page opens, then it renders inside the shell layout route", () => {
    const parents = SECTION_PATHS.map((path) => byPath[path]?.parentRoute);
    const shell = parents[0];

    expect(parents.every((parent) => parent !== undefined)).toBe(true);
    expect(shell?.id).not.toBe("__root__");
    expect(parents.every((parent) => parent === shell)).toBe(true);
    expect(shell?.parentRoute?.id).toBe("__root__");
  });

  // Spec: agent-os/specs/2026-12-14-2300-web-dashboard (Permissions). Imported here so a missing
  // feature fails only this test.
  it('Given the `/` route, when it renders, then it shows the dashboard page, not "Coming soon"', async () => {
    const dashboard = await import("./features/dashboard");

    const component = await pageOf(byPath["/"]);

    expect(component).toBe(dashboard.DashboardPage);
  });

  // Spec: agent-os/specs/2026-12-15-0715-web-money (States). Imported here so a missing feature
  // fails only this test.
  it('Given the `/money` route, when it renders, then it shows the money page, not "Coming soon"', async () => {
    const money = await import("./features/money");

    const component = await pageOf(byPath["/money"]);

    expect(component).toBe(money.MoneyPage);
  });

  // Spec: agent-os/specs/2026-12-25-2330-jobs-to-settle (B670).
  it("Given `/money/to-settle`, when it opens, then the jobs to settle list shows inside the shell", async () => {
    const money = (await import("./features/money")) as Record<string, unknown>;

    const route = byPath["/money/to-settle"];

    expect(route?.parentRoute).toBe(byPath["/money"]?.parentRoute);
    expect(await pageOf(route)).toBe(money.JobsToSettlePage);
  });

  // Spec: agent-os/specs/2026-12-23-0012-web-insights (One tech).
  it("Given `/insights/techs/<id>`, when it opens, then the tech page shows inside the shell and its search keeps only a month", async () => {
    const insights = (await import("./features/insights")) as Record<string, unknown>;

    const route = byPath["/insights/techs/$techId"];
    const search = route?.options.validateSearch as (raw: unknown) => unknown;

    expect(route).toBeDefined();
    expect(route?.parentRoute).toBe(byPath["/insights"]?.parentRoute);
    expect(insights.TechPage).toBeTypeOf("function");
    expect(await pageOf(route)).toBe(insights.TechPage);
    expect(search({ month: "2026-11", other: "x" })).toEqual({ month: "2026-11" });
    expect(search({ month: "soon" })).toEqual({});
  });

  it("Given the log in page, when it shows, then there is no sidebar (it is not under the shell)", () => {
    const logIn = byPath["/log-in"];

    expect(logIn?.parentRoute?.id).toBe("__root__");
  });

  it("Given a URL that matches no page, then the router has a not found page", () => {
    const shell = byPath["/jobs"]?.parentRoute;

    expect(
      Boolean(
        (router.options as Record<string, unknown>).notFoundComponent ??
          shell?.options.notFoundComponent,
      ),
    ).toBe(true);
  });

  it("Given a URL that matches no page, when it opens, then the router lands on the splat route under the shell and shows NotFoundPage inside ShellLayout", async () => {
    const memory = createRouter({
      routeTree,
      history: createMemoryHistory({ initialEntries: ["/nowhere"] }),
    });

    await memory.load();
    const matches = memory.state.matches;
    const byId = memory.routesById as unknown as Record<string, RouteNode | undefined>;
    const leaf = byId[matches[matches.length - 1]?.routeId ?? ""];
    const parent = byId[matches[matches.length - 2]?.routeId ?? ""];

    expect(matches.map((match) => match.routeId)).toEqual(["__root__", "/shell", "/shell/$"]);
    expect(matches.every((match) => match.status === "success")).toBe(true);
    expect(leaf?.options.component).toBe(NotFoundPage);
    expect(parent?.options.component).toBe(ShellLayout);
  });
});

// Spec: agent-os/specs/2026-12-14-2350-web-calendar (Permissions).
describe("router calendar", () => {
  it('Given the `/calendar` route, when it renders, then it shows the calendar page, not "Coming soon"', async () => {
    const calendar = await import("./features/calendar");

    const component = await pageOf(byPath["/calendar"]);

    expect(component).toBe(calendar.CalendarPage);
  });
});

// Spec: agent-os/specs/2026-12-15-0030-web-jobs-table (Table).
describe("router jobs", () => {
  it('Given the `/jobs` route, when it renders, then it shows the jobs page, not "Coming soon"', async () => {
    const jobs = await import("./features/jobs");

    const component = await pageOf(byPath["/jobs"]);

    expect(component).toBe(jobs.JobsPage);
  });
});

// Spec: agent-os/specs/2026-12-15-0555-web-customers (Table). Imported here so a missing feature
// fails only this test.
describe("router customers", () => {
  it('Given the `/customers` route, when it renders, then it shows the customers page, not "Coming soon"', async () => {
    const customers = await import("./features/customers");

    const component = await pageOf(byPath["/customers"]);

    expect(component).toBe(customers.CustomersPage);
  });
});

// Spec: agent-os/specs/2026-12-15-0555-web-insights (States).
describe("router insights", () => {
  it('Given the `/insights` route, when it renders, then it shows the insights page, not "Coming soon"', async () => {
    const insights = await import("./features/insights");

    const component = await pageOf(byPath["/insights"]);

    expect(component).toBe(insights.InsightsPage);
  });
});

// Spec: agent-os/specs/2026-12-15-1050-compare-months (States). A child route of Insights, the
// months in the URL search.
describe("router compare months", () => {
  it("Given the `/insights/compare` route, when it renders, then it shows the compare page", async () => {
    const insights = await import("./features/insights");

    const route = byPath["/insights/compare"];
    const page = await pageOf(route);

    expect(page).toBe(insights.ComparePage);
    expect(route?.parentRoute).toBe(byPath["/insights"]?.parentRoute);
  });
});

// Spec: agent-os/specs/2026-12-15-1520-monthly-archive-web (Open a month). A child route of
// Insights, the year in the URL search.
describe("router monthly archive", () => {
  it("Given `/insights/history`, when the sidebar shows, then Insights is marked, and the route renders the History page", async () => {
    const insights = await import("./features/insights");
    const { activeSection } = await import("./features/shell");

    const route = byPath["/insights/history"];
    const page = await pageOf(route);

    expect(activeSection("/insights/history")).toBe("insights");
    expect(page).toBeDefined();
    expect(page).toBe((insights as Record<string, unknown>).ArchivePage);
    expect(route?.parentRoute).toBe(byPath["/insights"]?.parentRoute);
  });
});

// Spec: agent-os/specs/2026-12-24-0730-web-customers-come-back (Month and business).
describe("router customers who come back (B465)", () => {
  it("Given `/insights/customers`, when it opens, then its page shows inside the shell with Insights marked, and a wrong month or anything else in the URL is dropped", async () => {
    const insights = (await import("./features/insights")) as Record<string, unknown>;
    const { activeSection } = await import("./features/shell");

    const route = byPath["/insights/customers"];
    const search = route?.options.validateSearch as (raw: unknown) => unknown;

    expect(route).toBeDefined();
    expect(route?.parentRoute).toBe(byPath["/insights"]?.parentRoute);
    expect(insights.ReturningCustomersPage).toBeTypeOf("function");
    expect(await pageOf(route)).toBe(insights.ReturningCustomersPage);
    expect(activeSection("/insights/customers")).toBe("insights");
    expect(search({ month: "2026-11", customer: "x" })).toEqual({ month: "2026-11" });
    expect(search({ month: "soon" })).toEqual({});
  });
});

// Spec: agent-os/specs/2026-12-18-2201-month-drilldown (J8, B266). The /jobs route reads the drill
// from the URL search: a good drill is kept as it is, a wrong one is dropped whole.
describe("router /jobs search (B266)", () => {
  const validate = (search: Record<string, unknown>) => {
    const read = byPath["/jobs"]?.options.validateSearch as
      | ((search: Record<string, unknown>) => Record<string, unknown>)
      | undefined;
    if (!read) throw new Error("the /jobs route has no validateSearch");
    return read(search);
  };

  it("[J6] Given /jobs?month=2026-11&payment=cash, when the route reads it, then the drill is kept", () => {
    expect(validate({ month: "2026-11", payment: "cash" })).toEqual({
      month: "2026-11",
      payment: "cash",
    });
  });

  it.each([
    ["a bad month", { month: "2026-13", payment: "cash" }],
    ["a bad value", { month: "2026-11", weekday: 7 }],
    ["two values", { month: "2026-11", payment: "cash", source: "google" }],
    ["a value with no month", { payment: "cash" }],
    ["unknown words", { foo: "bar" }],
  ])(
    "[J8] Given /jobs with %s, when the route reads it, then the page shows the plain list",
    (_, search) => {
      expect(validate(search)).toEqual({});
    },
  );
});

// Spec: agent-os/specs/2026-12-22-2001-web-today-v4 (Money opens by URL).
describe("router /money search (B346)", () => {
  const TECH = "0193b6a0-7c00-7000-8000-0000000000a1";
  const validate = (search: Record<string, unknown>) => {
    const read = byPath["/money"]?.options.validateSearch as
      | ((search: Record<string, unknown>) => Record<string, unknown>)
      | undefined;
    if (!read) throw new Error("the /money route has no validateSearch");
    return read(search);
  };

  it("Given `settle` with a value that is not a uuid, then it is dropped; a uuid and `questions=open` are kept", () => {
    expect(validate({ settle: TECH })).toEqual({ settle: TECH });
    expect(validate({ questions: "open" })).toEqual({ questions: "open" });
    expect(validate({ settle: TECH, business: TECH })).toEqual({ settle: TECH, business: TECH });
    expect(validate({ settle: "dani" })).toEqual({});
    expect(validate({ settle: 7, questions: "all" })).toEqual({});
  });

  it("Given a `business` that is not a uuid, then `settle` and `questions` are dropped too", () => {
    expect(validate({ settle: TECH, business: "mine" })).toEqual({});
    expect(validate({ questions: "open", business: "mine" })).toEqual({});
    expect(validate({ settle: TECH, business: 7 })).toEqual({});
    expect(validate({ settle: TECH, business: "" })).toEqual({});
  });
});

// Spec: agent-os/specs/2026-12-19-0905-web-create-account (Links).
describe("router create account (B275)", () => {
  it("Given no one signed in, when the create account path opens, then it is a bare page under the root showing the create account page", async () => {
    const auth = await import("./features/auth");

    const route = byPath["/create-account"];

    expect(route?.parentRoute?.id).toBe("__root__");
    expect(route?.options.component).toBe(auth.CreateAccountPage);
  });
});

// Spec: agent-os/specs/2026-12-22-2300-delete-account-screens (Find it).
describe("router my account (B324)", () => {
  it("Given `/settings/account`, when it renders, then it shows the My account page inside the shell, with Settings marked in the sidebar", async () => {
    const settings = await import("./features/settings");
    const { activeSection } = await import("./features/shell");

    const route = byPath["/settings/account"];
    const page = await pageOf(route);

    expect(page).toBeDefined();
    expect(page).toBe((settings as Record<string, unknown>).AccountPage);
    expect(route?.parentRoute).toBe(byPath["/settings"]?.parentRoute);
    expect(activeSection("/settings/account")).toBe("settings");
  });
});

// Spec: agent-os/specs/2026-12-25-2235-backgrounds-dark-mode (Appearance page, B672).
describe("router appearance (B672)", () => {
  it("Given web Settings, when Appearance opens, then `/settings/appearance` is inside the shell with Settings marked in the sidebar", async () => {
    const { activeSection } = await import("./features/shell");

    const route = byPath["/settings/appearance"];

    expect(route).toBeDefined();
    expect(route?.parentRoute).toBe(byPath["/settings"]?.parentRoute);
    expect(activeSection("/settings/appearance")).toBe("settings");
  });

  // look.js can't import the gate's lists: a new light page must be in both.
  it("Given Dark, when any page of the web opens, then its first paint is light only where the app keeps it light", async () => {
    const { isLightPage } = await import("./features/auth/auth-gate");
    const paths = Object.keys(byPath);

    const painted = paths.map((path) => [path, firstPaint({ path, saved: "dark" })]);

    expect(paths.length).toBeGreaterThan(20);
    expect(painted).toEqual(
      paths.map((path) => [path, isLightPage("owner", path) ? "light" : "dark"]),
    );
  });
});

// Spec: agent-os/specs/2026-12-22-0800-web-shell-v4 (Every route in the shell).
describe("router web shell v4 (B344)", () => {
  /** True when the route hangs under the route whose page is ShellLayout. */
  const inShell = (route: RouteNode | undefined): boolean => {
    for (let up = route?.parentRoute; up; up = up.parentRoute) {
      if (up.options.component === ShellLayout) return true;
    }
    return false;
  };

  it("Given each route under the shell (`/`, `/calendar`, `/jobs`, `/jobs/$jobId/estimate`, `/jobs/$jobId/invoice`, `/customers`, `/money`, `/insights`, `/insights/compare`, `/insights/history`, `/team`, `/settings`, `/settings/job-types`, an unknown path), when it renders, then it is inside the sidebar shell; `/log-in`, `/create-account` and the setup steps (B322) are not", async () => {
    const shellPaths = [
      "/",
      "/calendar",
      "/jobs",
      "/jobs/import",
      "/jobs/$jobId/estimate",
      "/jobs/$jobId/invoice",
      "/customers",
      "/money",
      "/insights",
      "/insights/compare",
      "/insights/history",
      "/team",
      "/settings",
      "/settings/job-types",
    ];
    const barePaths = [
      "/log-in",
      "/create-account",
      "/join",
      "/setup",
      "/setup/business",
      "/setup/job-types",
      "/setup/techs",
      "/setup/invite",
      "/setup/import",
      "/setup/ready",
    ];
    const memory = createRouter({
      routeTree,
      history: createMemoryHistory({ initialEntries: ["/no/such/page"] }),
    });

    await memory.load();
    const byId = memory.routesById as unknown as Record<string, RouteNode | undefined>;
    const unknownLeaf = byId[memory.state.matches.at(-1)?.routeId ?? ""];

    for (const path of shellPaths) {
      expect(byPath[path], path).toBeDefined();
      expect(inShell(byPath[path]), path).toBe(true);
    }
    expect(inShell(unknownLeaf)).toBe(true);
    for (const path of barePaths) {
      expect(byPath[path], path).toBeDefined();
      expect(inShell(byPath[path]), path).toBe(false);
    }
  });
});

// Spec: agent-os/specs/2026-12-22-2308-help-screens (B328). Imported here so a missing page fails
// only these tests.
describe("router help", () => {
  it("Given web Settings, when the Help tab is pressed, then `/settings/help` opens the help page under the shell", async () => {
    const settings = (await import("./features/settings")) as Record<string, unknown>;

    const route = byPath["/settings/help"];
    const page = await pageOf(route);

    expect(page).toBeDefined();
    expect(page).toBe(settings.HelpPage);
    expect(route?.parentRoute).toBe(byPath["/settings"]?.parentRoute);
  });

  it('Given a tech with no owner business on the web, when they open `/settings/help`, then "use the phone app" shows, as on every owner page', async () => {
    const { gateFor } = await import("./features/auth/auth-gate");

    const gate = gateFor("use_phone_app", "/settings/help");

    // The page must be there for an owner, behind the same guard.
    expect(byPath["/settings/help"]).toBeDefined();
    expect(gate).toBe("use_phone_app");
  });
});

// Spec: agent-os/specs/2026-12-23-0018-web-settings-job-types (B475).
describe("router settings job types (B475)", () => {
  it("Given Settings, then the tabs are Business, Job types, My account, Help, and Job types opens `/settings/job-types` with Settings marked in the sidebar", async () => {
    const settings = (await import("./features/settings")) as Record<string, unknown>;
    const { activeSection } = await import("./features/shell");

    const route = byPath["/settings/job-types"];
    const page = await pageOf(route);

    expect(page).toBeDefined();
    expect(page).toBe(settings.JobTypesPage);
    expect(route?.parentRoute).toBe(byPath["/settings"]?.parentRoute);
    expect(activeSection("/settings/job-types")).toBe("settings");
  });
});

// Spec: agent-os/specs/2026-12-23-0014-web-split-bundle (Sections). Each section's page is a file
// of its own; doors are imported here so a missing page fails only its own test.
describe("router split by section (B484)", () => {
  type Door = Record<string, unknown>;
  const SECTIONS: [path: string, page: string, door: () => Promise<Door>][] = [
    ["/", "DashboardPage", () => import("./features/dashboard")],
    ["/calendar", "CalendarPage", () => import("./features/calendar")],
    ["/jobs", "JobsPage", () => import("./features/jobs")],
    ["/jobs/import", "ImportPage", () => import("./features/imports")],
    ["/jobs/$jobId/estimate", "EstimatePage", () => import("./features/estimates")],
    ["/jobs/$jobId/invoice", "InvoicePage", () => import("./features/invoices")],
    ["/customers", "CustomersPage", () => import("./features/customers")],
    ["/money", "MoneyPage", () => import("./features/money")],
    ["/insights", "InsightsPage", () => import("./features/insights")],
    ["/insights/compare", "ComparePage", () => import("./features/insights")],
    ["/insights/history", "ArchivePage", () => import("./features/insights")],
    ["/insights/techs/$techId", "TechPage", () => import("./features/insights")],
    ["/insights/customers", "ReturningCustomersPage", () => import("./features/insights")],
    ["/team", "TeamPage", () => import("./features/team")],
    ["/settings", "SettingsPage", () => import("./features/settings")],
    ["/settings/account", "AccountPage", () => import("./features/settings")],
    ["/settings/appearance", "AppearancePage", () => import("./features/settings")],
    ["/settings/help", "HelpPage", () => import("./features/settings")],
    ["/settings/job-types", "JobTypesPage", () => import("./features/settings")],
    ["/setup/job-types", "SetupJobTypesPage", () => import("./features/setup")],
    ["/setup/techs", "SetupTechsPage", () => import("./features/setup")],
    ["/setup/invite", "SetupInvitePage", () => import("./features/setup")],
    ["/setup/import", "SetupImportPage", () => import("./features/setup")],
    ["/setup/ready", "SetupReadyPage", () => import("./features/setup")],
    ["/join", "JoinPage", () => import("./features/join")],
    ["/terms", "TermsPage", () => import("./features/legal")],
    ["/privacy", "PrivacyPage", () => import("./features/legal")],
  ];

  it.each(SECTIONS)(
    "Given the section route `%s`, when its page is loaded, then it is the page from its feature's door (%s)",
    async (path, name, door) => {
      const expected = (await door())[name];

      const isOwnFile = isLazy(byPath[path]);
      const page = await pageOf(byPath[path]);

      expect(isOwnFile, `${path} loads its page on its own`).toBe(true);
      expect(expected, `${name} is in the door`).toBeDefined();
      expect(page).toBe(expected);
    },
  );

  it("Given the router, when it is made, then no section page is loaded yet; the shell, not found, log in and create account pages are there at once", async () => {
    const auth = await import("./features/auth");
    const routes = router.routesById as unknown as Record<string, RouteNode | undefined>;

    const loadedAtOnce = SECTIONS.map(([path]) => path).filter((path) => !isLazy(byPath[path]));

    expect(routes["/shell"]?.options.component).toBe(ShellLayout);
    expect(routes["/shell/$"]?.options.component).toBe(NotFoundPage);
    expect(byPath["/log-in"]?.options.component).toBe(auth.LogInPage);
    expect(byPath["/create-account"]?.options.component).toBe(auth.CreateAccountPage);
    expect(loadedAtOnce).toEqual([]);
  });

  it('Given the router, then a link\'s section loads on hover, focus or touch (`defaultPreload` "intent")', () => {
    const { defaultPreload } = router.options;

    expect(defaultPreload).toBe("intent");
  });
});

// Spec: agent-os/specs/2026-12-23-0044-web-setup-first-steps (Pages and addresses).
describe("router setup steps (B322)", () => {
  const ID = "0193b6a0-7c00-7000-8000-00000000000a";
  const validate = (search: Record<string, unknown>) => {
    const read = byPath["/setup/business"]?.options.validateSearch as
      | ((search: Record<string, unknown>) => Record<string, unknown>)
      | undefined;
    if (!read) throw new Error("the /setup/business route has no validateSearch");
    return read(search);
  };

  it("Given `/setup/business`, when its search is read, then only a known trade and a uuid are kept", () => {
    const good = validate({ trade: "heating_and_air", businessId: ID, other: "x" });
    const wrong = validate({ trade: "wizard", businessId: "mine" });
    const builtIn = validate({ trade: "toString", businessId: 7 });

    expect(good).toEqual({ trade: "heating_and_air", businessId: ID });
    expect(wrong).toEqual({});
    expect(builtIn).toEqual({});
  });
});
