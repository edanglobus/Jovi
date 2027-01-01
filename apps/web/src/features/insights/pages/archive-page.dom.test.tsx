// Spec: agent-os/specs/2026-12-15-1520-monthly-archive-web (Months, Rows, Open a month, States,
// Permissions). The History page and This month with their hooks in happy-dom: what they ask the
// API, what they show and how they change the URL. No network: getApi is a fake; the signed in
// person is a fake. Both pages sit on a small test router (`/insights`, `/insights/history`) whose
// root gives the router's link, as the shell does.
// Assumed: `ArchivePage` reads `year` from the URL search with TanStack Router
// (`useSearch({ strict: false })`) and a chip press navigates. Markup: the title is the page's
// <h1>; each year chip is a role="radio" (`Segmented`) reading its year or "All time"; the months
// are a <table>, one <tr> per month, and a click on a row opens This month; banners are the shared
// Banner; This month's month chip is a button with aria-haspopup="menu" whose menu is role="menu"
// with one role="menuitemradio" per month.
// B211 (agent-os/specs/2026-12-15-1700-archive-export): Export to Excel is the B106 button in the
// History header ("Exporting…" while it runs); it asks `exportJobs` for the pressed year and the
// download is caught at URL.createObjectURL and the link's click, as on This month.
import {
  DAY_HOURS,
  exportJobs,
  type HistoryMonth,
  listHistoryMonths,
  type MonthNumbers,
  monthChoices,
  PRODUCT_NAME,
  WEEKDAYS,
  XLSX_MIME_TYPE,
} from "@jovi/shared";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  Link,
  Outlet,
  RouterProvider,
} from "@tanstack/react-router";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { finishedValue } from "../../../../test/owner-insights.fake";
import { type LinkComponent, LinkProvider } from "../../ui";
import * as insights from "..";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const A = "0193b6a0-7c00-7000-8000-00000000000a";
const B = "0193b6a0-7c00-7000-8000-00000000000b";

type Answer = { ok: true; value: unknown } | { ok: false; error: { code: string } };

const api = vi.hoisted(() => ({
  routes: [] as unknown[],
  historyAsked: [] as Record<string, unknown>[],
  monthAsked: [] as Record<string, unknown>[],
  exported: [] as Record<string, unknown>[],
  queued: [] as Record<string, unknown>[],
  history: (_query: Record<string, unknown>): unknown => undefined,
  exportJobs: (_body: Record<string, unknown>): unknown => undefined,
}));
vi.mock("../../../api", () => ({
  getApi: () => ({
    call: async (route: { id?: string }, input: Record<string, Record<string, unknown>>) => {
      api.routes.push(route);
      const answer = route.id ? fakeRoutes[route.id] : undefined;
      return answer ? answer(input) : { ok: false, error: { code: "internal" } };
    },
  }),
}));

/**
 * B303: the export reads the job count first (`searchJobs`, limit 1). Here every list is small
 * (at or under EXPORT_INSTANT_MAX_JOBS), so the export runs at once as before.
 */
const smallCount = (body: Record<string, unknown>) => ({
  ok: true,
  value: {
    items: [],
    nextCursor: null,
    totals: [{ businessId: body.businessId, jobs: 142, amountCents: 1842000 }],
  },
});

/** The fake API's answer per route id; each keeps what it was asked. */
const fakeRoutes: Record<string, (input: Record<string, Record<string, unknown>>) => unknown> = {
  listHistoryMonths: (input) => {
    api.historyAsked.push(input);
    return api.history(input.query ?? {});
  },
  getMonthInsights: (input) => monthAnswer(input.query ?? {}),
  // This month reads the owner's Insights (B460).
  getOwnerInsights: (input) => {
    const { month } = input.query ?? {};
    api.monthAsked.push(input.query ?? {});
    return { ok: true, value: finishedValue(typeof month === "string" ? month : "2026-12") };
  },
  getMonthBreakdowns: (input) => noBreakdowns(input.query ?? {}),
  // Tech pay (B235) has its own tests: here a month with no tech line.
  getTechPay: (input) => ({
    ok: true,
    value: {
      timeZone: "America/Chicago",
      month: typeof input.query?.month === "string" ? input.query.month : "2026-12",
      techs: [],
      total: { jobsDone: 0, revenueCents: 0, partsPaidBackCents: 0, shareCents: 0 },
    },
  }),
  searchJobs: (input) => smallCount(input.body ?? {}),
  exportJobs: (input) => {
    api.exported.push(input.body ?? {});
    return api.exportJobs(input.body ?? {});
  },
  // B312: an export re-routed after the instant 422 is queued: building, 2,480 jobs.
  queueJobsExport: (input) => {
    const body = input.body ?? {};
    api.queued.push(body);
    return {
      ok: true,
      value: {
        export: {
          id: body.id,
          businessId: body.businessId,
          state: "building",
          jobs: 2480,
          createdAt: "2026-12-15T18:00:00.000Z",
          readyAt: null,
          expiresAt: null,
        },
      },
    };
  },
};
const auth = vi.hoisted(() => ({ businesses: {} as Record<string, string[]> }));
vi.mock("../../auth", () => ({
  useBusinesses: () => auth.businesses,
  useUserId: () => null,
}));

const numbers = (parts: Partial<MonthNumbers> = {}): MonthNumbers => ({
  revenueCents: 1842000,
  jobsDone: 142,
  jobsCanceled: 6,
  averageCents: 12972,
  cancelRateBasisPoints: 420,
  businessProfitCents: 987000,
  earningsCents: null,
  ...parts,
});

/** This month's answer: the asked month, else the business's current month 2026-12. */
function monthAnswer(query: Record<string, unknown>): Answer {
  return {
    ok: true,
    value: {
      timeZone: "America/Chicago",
      month: typeof query.month === "string" ? query.month : "2026-12",
      scope: "business",
      current: numbers(),
      previous: numbers({ revenueCents: 1644600 }),
      myMonth: null,
    },
  };
}

function noBreakdowns(query: Record<string, unknown>): Answer {
  const month = typeof query.month === "string" ? query.month : "2026-12";
  return {
    ok: true,
    value: {
      timeZone: "America/Chicago",
      month,
      scope: "business",
      revenueByMonth: monthChoices(month)
        .slice(0, 6)
        .reverse()
        .map((one) => ({ month: one, revenueCents: 0 })),
      bestMonth: null,
      profitByJobType: [],
      byTech: [],
      // B192 lines: an empty month answers no rows and a 0 per weekday and hour.
      byPaymentMethod: [],
      byLeadSource: [],
      byWeekday: Array.from({ length: WEEKDAYS }, (_, weekday) => ({
        weekday,
        jobsDone: 0,
        revenueCents: 0,
      })),
      byHour: Array.from({ length: DAY_HOURS }, (_, hour) => ({
        hour,
        jobsDone: 0,
        revenueCents: 0,
      })),
      highlights: [],
    },
  };
}

const month = (id: string, parts: Partial<HistoryMonth> = {}): HistoryMonth => ({
  month: id,
  revenueCents: 1500000,
  jobsDone: 120,
  averageCents: 12500,
  businessProfitCents: 800000,
  earningsCents: null,
  settlement: "closed",
  ...parts,
});

// Newest first, as the API answers (design Monthly archive).
const MONTHS: HistoryMonth[] = [
  month("2026-12", { revenueCents: 600000, settlement: "open" }),
  month("2026-11", { revenueCents: 1842000, businessProfitCents: 987000, jobsDone: 142 }),
  month("2026-10", { revenueCents: 1640000 }),
  month("2026-09", { revenueCents: 1480000 }),
  month("2025-12", { revenueCents: 1000000 }),
  month("2025-11", { revenueCents: 900000 }),
];

const historyAnswer =
  (months: HistoryMonth[] = MONTHS) =>
  (): Answer => ({
    ok: true,
    value: {
      timeZone: "America/Chicago",
      scope: "business",
      years: [
        { year: 2026, revenueCents: 5562000, jobsDone: 480 },
        { year: 2025, revenueCents: 1900000, jobsDone: 240 },
      ],
      months,
    },
  });

// "PK\x03\x04": an xlsx starts as a zip.
const FILE_BASE64 = "UEsDBA==";
const FILE_BYTES = [80, 75, 3, 4];

/** The export's answer: the file's own count and per-business totals (B27). */
const exportAnswer =
  (jobs = 1204, totals = [{ businessId: A, jobs: 1204, amountCents: 15240000 }]) =>
  (): Answer => ({
    ok: true,
    value: { fileBase64: FILE_BASE64, mimeType: XLSX_MIME_TYPE, jobs, totals },
  });

// Sees insights, every job and may export: what the export button needs (8.6, F12).
const OWNER = ["analytics.view_all", "job.view_all", "export.run"];

/** What the download caught: blobs given to createObjectURL and links clicked. */
const download = {
  blobs: [] as Blob[],
  clicks: [] as { name: string; href: string | null }[],
};

const failed = (code: string): Answer => ({ ok: false, error: { code } });
const never = () => new Promise(() => undefined);

let host: HTMLElement;
let root: Root;
let client: QueryClient;
let online = true;
let router: ReturnType<typeof makeRouter>;

// The router's link, as the shell gives it, so a month's link moves through the router.
const RouterLink: LinkComponent = ({ href, ...rest }) => <Link to={href} {...rest} />;
const Missing = () => <p>ArchivePage is not exported</p>;
const ArchivePage =
  ((insights as Record<string, unknown>).ArchivePage as typeof Missing | undefined) ?? Missing;

function makeRouter(url: string) {
  const top = createRootRoute({
    component: () => (
      <LinkProvider value={RouterLink}>
        <Outlet />
      </LinkProvider>
    ),
  });
  const thisMonth = createRoute({
    getParentRoute: () => top,
    path: "/insights",
    component: insights.InsightsPage,
  });
  const history = createRoute({
    getParentRoute: () => top,
    path: "/insights/history",
    component: ArchivePage,
  });
  return createRouter({
    routeTree: top.addChildren([thisMonth, history]),
    history: createMemoryHistory({ initialEntries: [url] }),
  });
}

const settle = async () => {
  for (let i = 0; i < 5; i += 1) {
    await act(async () => {
      await vi.advanceTimersByTimeAsync(5);
    });
  }
};

// Each open mounts the page again: the router keeps its page from rendering again on a parent
// render, and the auth fake has no store to tell it the businesses changed.
let opened = 0;

async function open(url = "/insights/history") {
  router ??= makeRouter(url);
  opened += 1;
  await act(async () => {
    root.render(
      <QueryClientProvider client={client}>
        <RouterProvider key={opened} router={router} />
      </QueryClientProvider>,
    );
  });
  await settle();
}

const words = (one: Element) => one.textContent?.replace(/\s+/g, " ").trim() ?? "";
const shown = () => document.body.textContent?.replace(/\s+/g, " ") ?? "";
const title = () => words(document.querySelector("h1") ?? document.createElement("h1"));
const button = (name: string) =>
  [...document.querySelectorAll("button")].find(
    (one) => words(one) === name || one.getAttribute("aria-label") === name,
  );
const yearChips = () => [...document.querySelectorAll<HTMLElement>('[role="radio"]')];
const yearChip = (name: string) => yearChips().find((one) => words(one) === name);
const monthRows = () =>
  [...document.querySelectorAll<HTMLElement>("tr")].filter((one) => one.querySelector("td"));
const monthRow = (name: string) =>
  monthRows().find(
    (one) => one.querySelector("td") && words(one.querySelector("td") as Element) === name,
  );
const cells = (row: HTMLElement | undefined) =>
  [...(row?.querySelectorAll("td") ?? [])].map((one) => words(one));
const table = () => document.querySelector("table") ?? undefined;
const monthChip = () => document.querySelector<HTMLElement>('button[aria-haspopup="menu"]');
const menuItem = (name: string) =>
  [
    ...(document
      .querySelector('[role="menu"]')
      ?.querySelectorAll<HTMLElement>('[role="menuitemradio"], [role="menuitem"]') ?? []),
  ].find((one) => words(one) === name);
const banners = () => [
  ...document.querySelectorAll<HTMLElement>('[role="alert"], [role="status"]'),
];
const bannerWith = (text: string) => banners().find((one) => words(one).includes(text));
const isAbove = (first: Element | undefined, second: Element | undefined) =>
  Boolean(
    first && second && first.compareDocumentPosition(second) & Node.DOCUMENT_POSITION_FOLLOWING,
  );
const exportButton = () => button("Export to Excel") ?? button("Exporting…");
const bannerButton = (banner: HTMLElement | undefined, name: string) =>
  [...(banner?.querySelectorAll("button") ?? [])].find((one) => words(one) === name);
const location = () => router.state.location;
const search = () => location().search as Record<string, unknown>;

/** The value's own element or one around it up to its cell keeps it on one line cut with "…". */
function cutOnOneLine(text: string) {
  const own = [...document.querySelectorAll<HTMLElement>("td, td *")]
    .filter((one) => words(one) === text)
    .at(-1);
  for (let at: HTMLElement | null = own ?? null; at; at = at.parentElement) {
    if (at.classList.contains("truncate")) return true;
    if (at.tagName === "TD") return false;
  }
  return false;
}

async function press(target: HTMLElement | undefined | null) {
  if (!target) throw new Error("nothing to press");
  act(() => target.click());
  await settle();
}

async function reload() {
  await act(async () => {
    await client.invalidateQueries();
  });
  await settle();
}

beforeEach(() => {
  vi.useFakeTimers({
    toFake: ["setTimeout", "clearTimeout", "setInterval", "clearInterval", "Date"],
  });
  vi.setSystemTime(new Date("2026-12-15T18:00:00Z"));
  api.routes.length = 0;
  api.historyAsked.length = 0;
  api.monthAsked.length = 0;
  api.exported.length = 0;
  api.queued.length = 0;
  api.history = historyAnswer();
  api.exportJobs = exportAnswer();
  download.blobs.length = 0;
  download.clicks.length = 0;
  URL.createObjectURL = vi.fn((blob: Blob) => {
    download.blobs.push(blob);
    return "blob:jovi/1";
  });
  URL.revokeObjectURL = vi.fn();
  // Only the download's link is caught; a month's link still moves through the router.
  const click = HTMLAnchorElement.prototype.click;
  vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (
    this: HTMLAnchorElement,
  ) {
    if (!this.download) return click.call(this);
    download.clicks.push({ name: this.download, href: this.getAttribute("href") });
  });
  // Two businesses giving insights; the page shows the first by id (A).
  auth.businesses = { [B]: ["analytics.view_all"], [A]: ["analytics.view_all"] };
  online = true;
  vi.spyOn(window.navigator, "onLine", "get").mockImplementation(() => online);
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  router = undefined as unknown as ReturnType<typeof makeRouter>;
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe("archive page months", () => {
  it("Given the page opens, when it asks, then `listHistoryMonths` gets the business id and nothing else", async () => {
    await open();

    const routes = new Set(api.routes);

    expect([...routes]).toEqual([listHistoryMonths]);
    expect(api.historyAsked.length).toBeGreaterThan(0);
    for (const input of api.historyAsked) expect(input).toEqual({ query: { businessId: A } });
  });

  it('Given `years` 2026 and 2025, when the chips show, then they read "2026", "2025", "All time" in that order', async () => {
    await open();

    const labels = yearChips().map(words);

    expect(labels).toEqual(["2026", "2025", "All time"]);
  });

  it("Given no `year` in the URL search, or a year not in `years`, or a value that is not a year, when the page reads the search, then the newest year is pressed", async () => {
    for (const url of [
      "/insights/history",
      "/insights/history?year=2019",
      "/insights/history?year=soon",
    ]) {
      router = makeRouter(url);
      await open(url);

      expect(yearChip("2026")?.getAttribute("aria-checked"), url).toBe("true");
      expect(monthRow("November 2026"), url).toBeDefined();
      expect(monthRow("December 2025"), url).toBeUndefined();
    }
  });

  it("Given `year=2025`, when the table shows, then only the 2025 months show, newest first as answered", async () => {
    await open("/insights/history?year=2025");

    const names = monthRows().map((row) => cells(row)[0]);

    expect(names).toEqual(["December 2025", "November 2025"]);
  });

  it("Given `year=all`, when the table shows, then every month answered shows, newest first", async () => {
    await open("/insights/history?year=all");

    const names = monthRows().map((row) => cells(row)[0]);

    expect(names).toEqual([
      "December 2026Not settled up",
      "November 2026",
      "October 2026",
      "September 2026",
      "December 2025",
      "November 2025",
    ]);
  });

  // Spec: agent-os/specs/2026-12-27-0140-web-getting-around (Breadcrumbs).
  it("Given History opened from Money, then it says Money / History, also after another year is picked; else Insights / History", async () => {
    const crumb = () => document.querySelector('nav[aria-label="Breadcrumb"]') as HTMLElement;
    await open("/insights/history?from=money");
    const before = words(crumb());

    await press(yearChip("2025"));

    expect(before).toBe("Money / History");
    expect(search()).toEqual({ year: 2025, from: "money" });
    expect(words(crumb())).toBe("Money / History");
    expect(crumb().querySelector("a")?.getAttribute("href")).toBe("/money");

    router = makeRouter("/insights/history");
    await open();
    expect(words(crumb())).toBe("Insights / History");
    expect(crumb().querySelector("a")?.getAttribute("href")).toBe("/insights");
  });

  it("Given the owner presses the 2025 chip, when the URL changes, then `year` is 2025 and the chip shows pressed", async () => {
    await open("/insights/history");

    await press(yearChip("2025"));

    expect(location().pathname).toBe("/insights/history");
    expect(String(search().year)).toBe("2025");
    expect(yearChip("2025")?.getAttribute("aria-checked")).toBe("true");
    expect(yearChip("2026")?.getAttribute("aria-checked")).toBe("false");
    expect(monthRow("December 2025")).toBeDefined();
  });
});

describe("archive page rows", () => {
  it('Given November 2026 with revenue 1842000, profit 987000 and 142 jobs, when its row shows, then it reads "November 2026", "$18,420", "$9,870", "142"', async () => {
    await open();

    const november = cells(monthRow("November 2026"));

    expect(november.slice(0, 4)).toEqual(["November 2026", "$18,420", "$9,870", "142"]);
    expect(november).toHaveLength(6);
    expect(november).toContain("↑ 12%");
  });
});

describe("archive page open a month", () => {
  it("Given the row of November 2026, when it is clicked, then `/insights?month=2026-11` opens", async () => {
    await open();
    const row = monthRow("November 2026");

    await press(row?.querySelector("a") ?? row);

    expect(location().pathname).toBe("/insights");
    expect(String(search().month)).toBe("2026-11");
  });

  it('Given `/insights?month=2026-11`, when This month asks, then `getOwnerInsights` gets month 2026-11 and the month reads "November 2026"', async () => {
    await open("/insights?month=2026-11");

    expect(api.monthAsked).toContainEqual({ businessId: A, month: "2026-11" });
    expect(words(monthChip() as HTMLElement)).toContain("November 2026");
  });

  it("Given This month, when the owner picks October 2026 in the month menu, then the URL becomes `/insights?month=2026-10`", async () => {
    await open("/insights");
    await press(monthChip());

    await press(menuItem("October 2026"));

    expect(location().pathname).toBe("/insights");
    expect(String(search().month)).toBe("2026-10");
    expect(words(monthChip() as HTMLElement)).toContain("October 2026");
  });
});

describe("archive page states", () => {
  it('Given the months are loading with nothing held, when the page shows, then the loading state and "Adding up your numbers…" show', async () => {
    api.history = never;

    await open();

    expect(title()).toBe("History");
    expect(shown()).toContain("Adding up your numbers…");
    expect(document.querySelectorAll("[data-skeleton]").length).toBeGreaterThan(0);
  });

  it('Given the list failed, when the page shows, then "Reports couldn\'t load" shows with Try again, and Try again asks again', async () => {
    api.history = () => failed("internal");
    await open();
    const before = api.historyAsked.length;

    await press(button("Try again"));

    expect(title()).toBe("History");
    expect(shown()).toContain("Reports couldn't load");
    expect(api.historyAsked.length).toBeGreaterThan(before);
  });

  it("Given months were held, when the browser is offline or the API answers `service_unavailable`, then the offline banner shows above them", async () => {
    await open();
    online = false;
    act(() => {
      window.dispatchEvent(new Event("offline"));
    });
    await settle();
    const offlineOk = isAbove(bannerWith("You're offline"), table());
    online = true;
    act(() => {
      window.dispatchEvent(new Event("online"));
    });
    api.history = () => failed("service_unavailable");

    await reload();

    expect(offlineOk).toBe(true);
    expect(isAbove(bannerWith("You're offline"), table())).toBe(true);
    expect(cells(monthRow("November 2026"))[1]).toBe("$18,420");
  });

  it('Given months were held, when a reload fails with another code while online, then a "Couldn\'t refresh" banner shows above them', async () => {
    await open();
    api.history = () => failed("internal");

    await reload();

    const stale = bannerWith("Couldn't refresh");
    expect(stale).toBeDefined();
    expect(isAbove(stale, table())).toBe(true);
    expect(cells(monthRow("November 2026"))[1]).toBe("$18,420");
  });

  it('Given a very large amount or a long month name, when a row shows, then the value stays on one line cut with "…"', async () => {
    api.history = historyAnswer([
      month("2026-12", { revenueCents: 12_345_678_901_234 }),
      month("2026-09"),
    ]);

    await open();

    const large = cells(monthRow("December 2026"))[1] ?? "";
    expect(large).toBe("$123,456,789,012");
    expect(cutOnOneLine(large)).toBe(true);
    expect(cutOnOneLine("September 2026")).toBe(true);
  });
});

describe("archive page permissions", () => {
  it("Given a person with `analytics.view_all` in two businesses, when the page opens, then the months of the first business by id are asked", async () => {
    await open();

    const businesses = new Set(
      api.historyAsked.map((one) => (one.query as Record<string, unknown>).businessId),
    );

    expect([...businesses]).toEqual([A]);
  });

  it('Given a person with no business giving `analytics.view_all`, when the page shows, then "No access to insights" shows and nothing is asked', async () => {
    auth.businesses = { [A]: ["job.view_all"] };

    await open();

    expect(title()).toBe("History");
    expect(shown()).toContain("No access to insights");
    expect(api.routes).toEqual([]);
  });

  it("Given business A's months are shown, when the business in view changes to B, then A's months are not kept while B's load", async () => {
    await open();
    expect(shown()).toContain("$18,420");

    api.history = never;
    auth.businesses = { [B]: ["analytics.view_all"] };
    await open();

    const last = api.historyAsked.at(-1)?.query as Record<string, unknown> | undefined;
    expect(last?.businessId).toBe(B);
    expect(shown()).not.toContain("$18,420");
    expect(shown()).toContain("Adding up your numbers…");
  });

  it("Given the list answers 403, 404 or no business, then a 500, when the page shows, then the held months no longer show and the error state shows", async () => {
    for (const code of ["permission_denied", "not_found", "no_business"]) {
      client.clear();
      api.history = historyAnswer();
      await open();
      expect(shown(), code).toContain("$18,420");

      api.history = () => failed(code);
      await reload();

      expect(shown(), code).not.toContain("$18,420");
      expect(shown(), code).toContain("Reports couldn't load");

      api.history = () => failed("internal");
      await reload();

      expect(shown(), code).not.toContain("$18,420");
    }
  });

  it("Given a person without `export.run` or without `job.view_all` in the business, when the History page shows, then there is no Export to Excel button", async () => {
    for (const actions of [
      ["analytics.view_all", "job.view_all"],
      ["analytics.view_all", "export.run"],
    ]) {
      auth.businesses = { [A]: actions };

      await open();

      expect(monthRow("November 2026"), actions.join()).toBeDefined();
      expect(exportButton(), actions.join()).toBeUndefined();
    }
    expect(api.exported).toEqual([]);
  });

  it("Given a person with no business giving `analytics.view_all`, when the page shows, then there is no Export to Excel button and nothing is asked", async () => {
    auth.businesses = { [A]: ["job.view_all", "export.run"] };

    await open();

    expect(shown()).toContain("No access to insights");
    expect(exportButton()).toBeUndefined();
    expect(api.routes).toEqual([]);
  });

  it("Given an export banner for business A, when the business in view changes to B, then A's banner goes and Try again never asks with A's id", async () => {
    auth.businesses = { [B]: OWNER, [A]: OWNER };
    api.exportJobs = () => failed("internal");
    await open();
    await press(exportButton());
    expect(bannerWith("Export failed")).toBeDefined();

    auth.businesses = { [B]: OWNER };
    await open();
    const afterChange = bannerWith("Export failed");
    await press(exportButton());
    await press(bannerButton(bannerWith("Export failed"), "Try again"));

    expect(api.historyAsked.at(-1)?.query).toEqual({ businessId: B });
    expect(afterChange).toBeUndefined();
    expect(api.exported.map((one) => one.businessId)).toEqual([A, B, B]);
  });
});

describe("archive page export to excel", () => {
  beforeEach(() => {
    auth.businesses = { [B]: OWNER, [A]: OWNER };
  });

  it('Given `export.run` and `job.view_all` in the business, when the History page shows, then the header shows "Export to Excel"', async () => {
    await open();

    const shownButton = button("Export to Excel") as HTMLButtonElement | undefined;

    expect(shownButton).toBeDefined();
    expect(shownButton?.disabled).toBe(false);
    expect(isAbove(shownButton, table())).toBe(true);
  });

  it("Given the months are still loading, or the browser is offline, when the page shows, then Export to Excel is off", async () => {
    api.history = never;
    await open();
    const loading = exportButton() as HTMLButtonElement | undefined;
    await press(loading);
    act(() => root.unmount());
    root = createRoot(host);
    client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    api.history = historyAnswer();
    online = false;
    router = makeRouter("/insights/history");

    await open();
    const offline = exportButton() as HTMLButtonElement | undefined;
    await press(offline);

    expect(loading).toBeDefined();
    expect(loading?.disabled).toBe(true);
    expect(offline).toBeDefined();
    expect(offline?.disabled).toBe(true);
    expect(api.exported).toEqual([]);
  });

  it('Given an export is running, when the button shows, then it reads "Exporting…" and is off, and a second press asks nothing', async () => {
    api.exportJobs = never;
    await open();

    await press(exportButton());
    const running = button("Exporting…") as HTMLButtonElement | undefined;
    await press(running);

    expect(running).toBeDefined();
    expect(running?.disabled).toBe(true);
    expect(api.exported).toHaveLength(1);
  });

  it("Given the 2025 chip pressed after 2026, when the owner exports, then the ask holds 2025's bounds, not 2026's", async () => {
    await open();
    await press(exportButton());

    await press(yearChip("2025"));
    await press(exportButton());

    expect(api.routes).toContain(exportJobs);
    expect(api.exported).toHaveLength(2);
    expect(api.exported[0]).toMatchObject({
      businessId: A,
      from: "2026-01-01T06:00:00.000Z",
      to: "2027-01-01T06:00:00.000Z",
    });
    expect(api.exported[1]).toEqual({
      businessId: A,
      from: "2025-01-01T06:00:00.000Z",
      to: "2026-01-01T06:00:00.000Z",
      statuses: ["done", "canceled"],
    });
  });

  it(`Given the export answers 1204 jobs for 2026, when the file downloads, then it is named "${PRODUCT_NAME} · 2026 · 1,204 jobs.xlsx" with the answered MIME type and bytes; given All time and 1 job, "${PRODUCT_NAME} · All time · 1 job.xlsx"`, async () => {
    await open();
    await press(exportButton());
    api.exportJobs = exportAnswer(1, [{ businessId: A, jobs: 1, amountCents: 12500 }]);

    await press(yearChip("All time"));
    await press(exportButton());

    expect(api.exported[1]).toEqual({ businessId: A, statuses: ["done", "canceled"] });
    expect(download.clicks.map((one) => one.name)).toEqual([
      `${PRODUCT_NAME} · 2026 · 1,204 jobs.xlsx`,
      `${PRODUCT_NAME} · All time · 1 job.xlsx`,
    ]);
    const blob = download.blobs[0];
    expect(blob?.type).toBe(XLSX_MIME_TYPE);
    expect([...new Uint8Array((await blob?.arrayBuffer()) ?? new ArrayBuffer(0))]).toEqual(
      FILE_BYTES,
    );
  });

  it('Given the export answers 1204 jobs and totals 15240000 for the business, when it is done, then the banner reads "Downloaded 1,204 jobs, $152,400" and "The file is in your downloads."', async () => {
    api.exportJobs = exportAnswer(1204, [{ businessId: A, jobs: 1204, amountCents: 15240000 }]);
    await open();

    await press(exportButton());

    const banner = bannerWith("Downloaded");
    expect(banner).toBeDefined();
    expect(words(banner as HTMLElement)).toContain("Downloaded 1,204 jobs, $152,400");
    expect(words(banner as HTMLElement)).toContain("The file is in your downloads.");
    expect(isAbove(banner, table())).toBe(true);
  });

  it('Given the export answers 422 `export_too_large` (the list grew past 2,000 after the count), when it is done, then nothing downloads, the same year goes to the queue (B312) and no "Too many jobs to export" banner shows', async () => {
    api.exportJobs = () => failed("export_too_large");
    await open("/insights/history?year=all");

    await press(exportButton());

    expect(download.clicks).toEqual([]);
    expect(api.queued).toHaveLength(1);
    const { id: _id, ...filters } = api.queued[0] ?? {};
    expect(filters).toEqual(api.exported[0]);
    expect(bannerWith("Too many jobs to export")).toBeUndefined();
    expect(bannerWith("Building your Excel file")).toBeDefined();
  });

  it('Given the export fails with another error, when it is done, then the banner reads "Export failed" with Try again, and Try again asks the same year again', async () => {
    api.exportJobs = () => failed("internal");
    await open("/insights/history?year=2025");
    await press(exportButton());
    const banner = bannerWith("Export failed");

    await press(bannerButton(banner, "Try again"));

    expect(banner).toBeDefined();
    expect(api.exported).toHaveLength(2);
    expect(api.exported[0]).toMatchObject({ from: "2025-01-01T06:00:00.000Z" });
    expect(api.exported[1]).toEqual(api.exported[0]);
    expect(download.clicks).toEqual([]);
  });

  it("Given a banner after exporting 2026, when the owner presses another chip, then the banner goes", async () => {
    await open();
    await press(exportButton());
    const before = bannerWith("Downloaded");

    await press(yearChip("2025"));

    expect(before).toBeDefined();
    expect(yearChip("2025")?.getAttribute("aria-checked")).toBe("true");
    expect(bannerWith("Downloaded")).toBeUndefined();
  });

  it("Given This month, when the owner exports, then it still asks the month's bounds and names the file as before (shared export hook)", async () => {
    api.exportJobs = exportAnswer(142, [{ businessId: A, jobs: 142, amountCents: 1842000 }]);
    await open("/insights");

    await press(exportButton());

    expect(api.exported).toEqual([
      {
        businessId: A,
        from: "2026-12-01T06:00:00.000Z",
        to: "2027-01-01T06:00:00.000Z",
        statuses: ["done", "canceled"],
      },
    ]);
    expect(download.clicks.map((one) => one.name)).toEqual([
      `${PRODUCT_NAME} · Dec 2026 · 142 jobs.xlsx`,
    ]);
    expect(bannerWith("Downloaded 142 jobs, $18,420.00")).toBeDefined();
  });
});

/** An export answer the test gives by hand, so a run stays pending while the owner moves on. */
function heldExport() {
  const gives: ((answer: Answer) => void)[] = [];
  return {
    answer: () => new Promise<Answer>((resolve) => gives.push(resolve)),
    give: async (answer: Answer) => {
      await act(async () => {
        for (const give of gives.splice(0)) give(answer);
      });
      await settle();
    },
  };
}

// B213 (agent-os/specs/2026-12-15-1650-history-export-once): a chip press while exporting.
describe("archive page chip press while exporting", () => {
  beforeEach(() => {
    auth.businesses = { [B]: OWNER, [A]: OWNER };
  });

  it('Given an export of 2026 is running, when the owner presses the 2025 chip, then the year in view is 2025 and the button still reads "Exporting…" and is off', async () => {
    api.exportJobs = never;
    await open();
    await press(exportButton());

    await press(yearChip("2025"));

    const running = button("Exporting…") as HTMLButtonElement | undefined;
    expect(String(search().year)).toBe("2025");
    expect(yearChip("2025")?.getAttribute("aria-checked")).toBe("true");
    expect(running).toBeDefined();
    expect(running?.disabled).toBe(true);
  });

  it("Given an export of 2026 is running and the owner pressed the 2025 chip, when they press Export to Excel, then nothing more is asked (`exportJobs` called once)", async () => {
    api.exportJobs = never;
    await open();
    await press(exportButton());
    await press(yearChip("2025"));

    await press(exportButton());

    expect(api.exported).toHaveLength(1);
    expect(api.exported[0]).toMatchObject({ from: "2026-01-01T06:00:00.000Z" });
  });

  it("Given an export of 2026 is running and the owner pressed the 2025 chip, when the answer comes, then the 2026 file downloads once and no banner shows over 2025", async () => {
    const held = heldExport();
    api.exportJobs = held.answer;
    await open();
    await press(exportButton());
    await press(yearChip("2025"));
    await press(exportButton());

    await held.give(exportAnswer()());

    expect(download.clicks.map((one) => one.name)).toEqual([
      `${PRODUCT_NAME} · 2026 · 1,204 jobs.xlsx`,
    ]);
    expect(api.exported).toHaveLength(1);
    expect(yearChip("2025")?.getAttribute("aria-checked")).toBe("true");
    expect(bannerWith("Downloaded")).toBeUndefined();
  });

  it('Given an export of 2026 is running and the owner pressed the 2025 chip, when the export fails, then no "Export failed" banner or Try again shows over 2025', async () => {
    const held = heldExport();
    api.exportJobs = held.answer;
    await open();
    await press(exportButton());
    await press(yearChip("2025"));
    await press(exportButton());

    await held.give(failed("internal"));

    expect(api.exported).toHaveLength(1);
    expect(yearChip("2025")?.getAttribute("aria-checked")).toBe("true");
    expect(bannerWith("Export failed")).toBeUndefined();
    expect(button("Try again")).toBeUndefined();
  });

  it('Given the 2026 run has ended after the 2025 chip press, when the button shows, then it reads "Export to Excel" and is on, and a press asks 2025\'s bounds', async () => {
    const held = heldExport();
    api.exportJobs = held.answer;
    await open();
    await press(exportButton());
    await press(yearChip("2025"));
    await press(exportButton());
    await held.give(exportAnswer()());
    api.exportJobs = exportAnswer();

    const ready = button("Export to Excel") as HTMLButtonElement | undefined;
    await press(ready);

    expect(ready).toBeDefined();
    expect(ready?.disabled).toBe(false);
    expect(api.exported).toHaveLength(2);
    expect(api.exported[1]).toEqual({
      businessId: A,
      from: "2025-01-01T06:00:00.000Z",
      to: "2026-01-01T06:00:00.000Z",
      statuses: ["done", "canceled"],
    });
  });

  it("Given no export is running and a banner shows after exporting 2026, when the owner presses another chip, then the banner goes (B211, unchanged)", async () => {
    await open();
    await press(exportButton());
    const before = bannerWith("Downloaded");

    await press(yearChip("2025"));

    expect(before).toBeDefined();
    expect(yearChip("2025")?.getAttribute("aria-checked")).toBe("true");
    expect(bannerWith("Downloaded")).toBeUndefined();
  });
});

describe("archive page chip press while exporting permissions", () => {
  it("Given an export for business A is running and the owner pressed another chip, when the answer comes, then the banner and Try again never use another business's id (B211 lines stay green)", async () => {
    auth.businesses = { [B]: OWNER, [A]: OWNER };
    const held = heldExport();
    api.exportJobs = held.answer;
    await open();
    await press(exportButton());
    await press(yearChip("2025"));
    await press(exportButton());

    await held.give(failed("internal"));
    api.exportJobs = () => failed("internal");
    await press(exportButton());
    await press(bannerButton(bannerWith("Export failed"), "Try again"));

    expect(api.exported.map((one) => one.businessId)).toEqual([A, A, A]);
    expect(api.exported[1]).toMatchObject({ from: "2025-01-01T06:00:00.000Z" });
    expect(api.exported[2]).toEqual(api.exported[1]);
  });
});

// B217 (agent-os/specs/2026-12-15-1726-export-business-change): a business change while an
// export runs. A business change mounts the page again here (see `open`), like a remount.
const BOTH = { [B]: OWNER, [A]: OWNER };
const ONLY_B = { [B]: OWNER };

describe("archive page business change while exporting", () => {
  beforeEach(() => {
    auth.businesses = BOTH;
  });

  it('Given an export for business A is running, when the business in view changes to B, then B\'s button reads "Export to Excel" and is on', async () => {
    api.exportJobs = never;
    await open();
    await press(exportButton());

    auth.businesses = ONLY_B;
    await open();

    const shownButton = exportButton() as HTMLButtonElement | undefined;
    expect(api.historyAsked.at(-1)?.query).toEqual({ businessId: B });
    expect(words(shownButton as HTMLElement)).toBe("Export to Excel");
    expect(shownButton?.disabled).toBe(false);
  });

  it("Given an export for business A is running and the business changed to B, when A's answer comes, then A's file downloads once and no banner shows on B", async () => {
    const held = heldExport();
    api.exportJobs = held.answer;
    await open();
    await press(exportButton());
    auth.businesses = ONLY_B;
    await open();

    await held.give(exportAnswer()());

    expect(download.clicks.map((one) => one.name)).toEqual([
      `${PRODUCT_NAME} · 2026 · 1,204 jobs.xlsx`,
    ]);
    expect(api.exported.map((one) => one.businessId)).toEqual([A]);
    expect(bannerWith("Downloaded")).toBeUndefined();
  });

  it('Given an export for business A is running and the business changed to B, when A\'s export fails, then no "Export failed" banner or Try again shows on B', async () => {
    const held = heldExport();
    api.exportJobs = held.answer;
    await open();
    await press(exportButton());
    auth.businesses = ONLY_B;
    await open();

    await held.give(failed("internal"));

    expect(api.historyAsked.at(-1)?.query).toEqual({ businessId: B });
    expect(bannerWith("Export failed")).toBeUndefined();
    expect(button("Try again")).toBeUndefined();
  });

  it("Given an export for business A is running and the business changed to B, when the owner presses Export to Excel, then `exportJobs` is asked with B's id and B's year bounds", async () => {
    api.exportJobs = never;
    await open();
    await press(exportButton());
    auth.businesses = ONLY_B;
    await open();

    await press(exportButton());

    expect(api.exported).toHaveLength(2);
    expect(api.exported[1]).toEqual({
      businessId: B,
      from: "2026-01-01T06:00:00.000Z",
      to: "2027-01-01T06:00:00.000Z",
      statuses: ["done", "canceled"],
    });
  });

  it('Given exports for A and then B are running, when B\'s button shows, then it reads "Exporting…" and is off, and a press asks nothing more', async () => {
    api.exportJobs = never;
    await open();
    await press(exportButton());
    auth.businesses = ONLY_B;
    await open();
    await press(exportButton());

    const running = button("Exporting…") as HTMLButtonElement | undefined;
    await press(running);

    expect(running).toBeDefined();
    expect(running?.disabled).toBe(true);
    expect(api.exported.map((one) => one.businessId)).toEqual([A, B]);
  });

  it('Given an export for business A is running and the business changed to B, when the business changes back to A before A\'s answer, then the button reads "Exporting…" and is off, and a press asks nothing more', async () => {
    api.exportJobs = never;
    await open();
    await press(exportButton());
    auth.businesses = ONLY_B;
    await open();

    auth.businesses = BOTH;
    await open();
    const running = button("Exporting…") as HTMLButtonElement | undefined;
    await press(exportButton());

    expect(api.historyAsked.at(-1)?.query).toEqual({ businessId: A });
    expect(running).toBeDefined();
    expect(running?.disabled).toBe(true);
    expect(api.exported.map((one) => one.businessId)).toEqual([A]);
  });

  it("Given an export for business A is running and the owner went to B and back to A, when A's answer comes, then A's file downloads once and A's banner shows", async () => {
    const held = heldExport();
    api.exportJobs = held.answer;
    await open();
    await press(exportButton());
    auth.businesses = ONLY_B;
    await open();
    auth.businesses = BOTH;
    await open();
    await press(exportButton());

    await held.give(exportAnswer()());

    expect(download.clicks.map((one) => one.name)).toEqual([
      `${PRODUCT_NAME} · 2026 · 1,204 jobs.xlsx`,
    ]);
    expect(api.exported.map((one) => one.businessId)).toEqual([A]);
    expect(bannerWith("Downloaded 1,204 jobs, $152,400")).toBeDefined();
  });

  it('Given an export for business A ended while B was in view, when the business changes back to A, then no banner from that run shows and the button reads "Export to Excel" and is on', async () => {
    const held = heldExport();
    api.exportJobs = held.answer;
    await open();
    await press(exportButton());
    auth.businesses = ONLY_B;
    await open();
    await held.give(exportAnswer()());

    auth.businesses = BOTH;
    await open();

    const shownButton = exportButton() as HTMLButtonElement | undefined;
    expect(api.historyAsked.at(-1)?.query).toEqual({ businessId: A });
    expect(download.clicks).toHaveLength(1);
    expect(bannerWith("Downloaded")).toBeUndefined();
    expect(words(shownButton as HTMLElement)).toBe("Export to Excel");
    expect(shownButton?.disabled).toBe(false);
  });
});

describe("archive page business change while exporting permissions", () => {
  it("Given an export for business A is running and the business changed to B, when any banner or Try again shows on B, then it never uses A's id (Try again asks B's own last ask only)", async () => {
    auth.businesses = BOTH;
    const held = heldExport();
    api.exportJobs = held.answer;
    await open();
    await press(exportButton());
    auth.businesses = ONLY_B;
    await open();
    await press(exportButton());

    await held.give(failed("internal"));
    api.exportJobs = () => failed("internal");
    await press(bannerButton(bannerWith("Export failed"), "Try again"));

    expect(api.exported.map((one) => one.businessId)).toEqual([A, B, B]);
    expect(api.exported[2]).toEqual(api.exported[1]);
  });
});

// B215 (agent-os/specs/2026-12-15-1710-history-empty-state): an answer with no month holding a
// job shows design 07 Empty (the shared EmptyState, its title an <h2>), no year chips, no table.
const ZERO = { revenueCents: 0, businessProfitCents: 0, jobsDone: 0, averageCents: null };

/** A new business: one or more `$0` months (or none), its years with 0 jobs. */
const emptyAnswer =
  (months: HistoryMonth[] = [month("2026-12", ZERO), month("2026-11", ZERO)]) =>
  (): Answer => ({
    ok: true,
    value: {
      timeZone: "America/Chicago",
      scope: "business",
      years: months.length > 0 ? [{ year: 2026, revenueCents: 0, jobsDone: 0 }] : [],
      months,
    },
  });

const emptyTitle = () =>
  [...document.querySelectorAll("h2")].find(
    (one) => words(one) === "Nothing collected in this period",
  );

describe("archive page empty state", () => {
  it("Given an empty answer held, when the browser is offline, then the offline banner shows above the empty state", async () => {
    api.history = emptyAnswer();
    await open();
    online = false;

    act(() => {
      window.dispatchEvent(new Event("offline"));
    });
    await settle();

    const offline = bannerWith("You're offline");
    const empty = emptyTitle();
    const chips = yearChips();
    const held = table();
    // Back online, so the next test does not start offline.
    online = true;
    act(() => {
      window.dispatchEvent(new Event("online"));
    });
    expect(offline).toBeDefined();
    expect(empty).toBeDefined();
    expect(isAbove(offline, empty)).toBe(true);
    expect(chips).toEqual([]);
    expect(held).toBeUndefined();
  });

  it('Given an empty answer held, when a reload fails with another code while online, then the "Couldn\'t refresh" banner shows above the empty state', async () => {
    api.history = emptyAnswer();
    await open();
    api.history = () => failed("internal");

    await reload();

    const stale = bannerWith("Couldn't refresh");
    expect(stale).toBeDefined();
    expect(emptyTitle()).toBeDefined();
    expect(isAbove(stale, emptyTitle())).toBe(true);
    expect(yearChips()).toEqual([]);
    expect(table()).toBeUndefined();
  });

  it('Given months where only an older month has jobs, when the page shows, then the chips and table show, and the months with no jobs read "$0" and "0"', async () => {
    api.history = emptyAnswer([
      month("2026-12", ZERO),
      month("2026-11", { revenueCents: 12500, businessProfitCents: 7000, jobsDone: 1 }),
    ]);

    await open();

    expect(emptyTitle()).toBeUndefined();
    expect(yearChips().map(words)).toEqual(["2026", "All time"]);
    expect(table()).toBeDefined();
    expect(cells(monthRow("December 2026")).slice(0, 4)).toEqual([
      "December 2026",
      "$0",
      "$0",
      "0",
    ]);
    expect(cells(monthRow("November 2026"))[3]).toBe("1");
  });
});

describe("archive page empty state permissions", () => {
  it("Given business A has months with jobs, when the business in view changes to B with an empty answer, then A's rows are gone and B's empty state shows", async () => {
    await open();
    expect(monthRow("November 2026")).toBeDefined();

    api.history = (query) => (query.businessId === B ? emptyAnswer()() : historyAnswer()());
    auth.businesses = { [B]: ["analytics.view_all"] };
    await open();

    const last = api.historyAsked.at(-1)?.query as Record<string, unknown> | undefined;
    expect(last?.businessId).toBe(B);
    expect(shown()).not.toContain("$18,420");
    expect(monthRow("November 2026")).toBeUndefined();
    expect(emptyTitle()).toBeDefined();
    expect(table()).toBeUndefined();
  });
});
