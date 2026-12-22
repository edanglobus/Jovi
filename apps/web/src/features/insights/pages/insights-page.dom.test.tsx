// Spec: agent-os/specs/2026-12-15-0555-web-insights (Month, Export to Excel, States, Permissions).
// The whole page with its hooks in happy-dom: what it asks the API and what it shows. No network:
// getApi is a fake; the signed in person is a fake; the download is caught at URL.createObjectURL
// and the link's click.
// Assumed markup: the title is the page's <h1>; the month chip is a button with
// aria-haspopup="menu" whose menu is role="menu" with one role="menuitemradio" (or "menuitem")
// per month; Export to Excel is a button reading "Export to Excel" ("Exporting…" while it runs)
// with `disabled` when off; each tile is a <section> whose first child is its label and second its
// value; while loading each skeleton tile has data-skeleton="tile"; banners are the shared Banner.
import {
  DAY_HOURS,
  exportJobs,
  getMonthInsights,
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
  Outlet,
  RouterProvider,
} from "@tanstack/react-router";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { InsightsPage } from "..";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const A = "0193b6a0-7c00-7000-8000-00000000000a";
const B = "0193b6a0-7c00-7000-8000-00000000000b";
const CHICAGO = "America/Chicago";
// "PK\x03\x04", the first bytes of every .xlsx file.
const FILE_BASE64 = "UEsDBA==";
const FILE_BYTES = [0x50, 0x4b, 0x03, 0x04];

type Answer = { ok: true; value: unknown } | { ok: false; error: { code: string } };

const api = vi.hoisted(() => ({
  routes: [] as unknown[],
  monthAsked: [] as Record<string, unknown>[],
  exported: [] as Record<string, unknown>[],
  month: (_query: Record<string, unknown>): unknown => undefined,
  exportJobs: (_body: Record<string, unknown>): unknown => undefined,
}));
vi.mock("../../../api", () => ({
  getApi: () => ({
    call: async (route: { id?: string }, input: Record<string, Record<string, unknown>>) => {
      api.routes.push(route);
      if (route.id === "getMonthInsights") {
        api.monthAsked.push(input.query ?? {});
        return api.month(input.query ?? {});
      }
      if (route.id === "exportJobs") {
        api.exported.push(input.body ?? {});
        return api.exportJobs(input.body ?? {});
      }
      return quietCards(route.id, input.query ?? input.body ?? {});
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

/** B312: the queue's 202 for an export re-routed after the instant 422: building, 2,480 jobs. */
const queuedAnswer = (body: Record<string, unknown>) => ({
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
});

/**
 * The breakdowns (B191) and tech pay (B235) have their own tests (insights-breakdowns and
 * insights-tech-pay .dom.test.tsx): here they answer an empty month, so their failed lines' Try
 * again never mix with the page's. Any other route fails.
 */
function quietCards(id: string | undefined, query: Record<string, unknown>) {
  if (id === "searchJobs") return smallCount(query);
  if (id === "queueJobsExport") return queuedAnswer(query);
  if (id === "getMonthBreakdowns") return noBreakdowns(query);
  if (id === "getTechPay") return noTechPay(query);
  return { ok: false, error: { code: "internal" } };
}

const noTechPay = (query: Record<string, unknown>) => ({
  ok: true,
  value: {
    timeZone: "America/Chicago",
    month: typeof query.month === "string" ? query.month : "2026-11",
    techs: [],
    total: { jobsDone: 0, revenueCents: 0, partsPaidBackCents: 0, shareCents: 0 },
  },
});

const noBreakdowns = (query: Record<string, unknown>) => {
  const month = typeof query.month === "string" ? query.month : "2026-11";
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
};
// The signed in person's businesses as a small store, like the real useBusinesses: `change`
// tells the shown page without mounting it again (B212).
const auth = vi.hoisted(() => ({
  businesses: {} as Record<string, string[]>,
  listeners: new Set<() => void>(),
}));
vi.mock("../../auth", async () => {
  const { useSyncExternalStore } = await import("react");
  const subscribe = (listener: () => void) => {
    auth.listeners.add(listener);
    return () => auth.listeners.delete(listener);
  };
  return {
    useBusinesses: () => useSyncExternalStore(subscribe, () => auth.businesses),
  };
});

/** The business in view changes on the shown page, with no new mount. */
async function changeBusinesses(next: Record<string, string[]>) {
  await act(async () => {
    auth.businesses = next;
    for (const listener of auth.listeners) listener();
  });
  await settle();
}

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

/** The month answer: the asked month, else `current` (the business's current month). */
const monthAnswer =
  (current = "2026-11", parts: Partial<MonthNumbers> = {}) =>
  (query: Record<string, unknown>): Answer => ({
    ok: true,
    value: {
      timeZone: CHICAGO,
      month: typeof query.month === "string" ? query.month : current,
      scope: "business",
      current: numbers(parts),
      previous: numbers({ revenueCents: 1644600, jobsDone: 133 }),
      myMonth: null,
    },
  });

const exportAnswer = (): Answer => ({
  ok: true,
  value: {
    fileBase64: FILE_BASE64,
    mimeType: XLSX_MIME_TYPE,
    jobs: 142,
    totals: [{ businessId: A, jobs: 142, amountCents: 1842000 }],
  },
});

// Sees insights, every job and may export: what the export button needs (8.6, F12).
const OWNER = ["analytics.view_all", "job.view_all", "export.run"];

const failed = (code: string): Answer => ({ ok: false, error: { code } });
const never = () => new Promise(() => undefined);

let host: HTMLElement;
let root: Root;
let client: QueryClient;
let online = true;

/** What the download caught: blobs given to createObjectURL, links clicked, URLs freed. */
const download = {
  blobs: [] as Blob[],
  clicks: [] as { name: string; href: string | null; onPage: boolean }[],
  freed: [] as string[],
};

const settle = async () => {
  for (let i = 0; i < 5; i += 1) {
    await act(async () => {
      await vi.advanceTimersByTimeAsync(5);
    });
  }
};

// This month reads its month from the URL search (B189), so the page sits on a small test router
// at `/insights`. Each open mounts the page again: the router keeps its page from rendering again
// on a parent render, and the auth fake has no store to tell it the businesses changed.
let router: ReturnType<typeof makeRouter> | undefined;
let opened = 0;

function makeRouter(url: string) {
  const top = createRootRoute({ component: Outlet });
  const thisMonth = createRoute({
    getParentRoute: () => top,
    path: "/insights",
    component: InsightsPage,
  });
  return createRouter({
    routeTree: top.addChildren([thisMonth]),
    history: createMemoryHistory({ initialEntries: [url] }),
  });
}

async function open(url = "/insights") {
  router ??= makeRouter(url);
  opened += 1;
  const shownRouter = router;
  await act(async () => {
    root.render(
      <QueryClientProvider client={client}>
        <RouterProvider key={opened} router={shownRouter} />
      </QueryClientProvider>,
    );
  });
  await settle();
}

const words = (one: Element) => one.textContent?.replace(/\s+/g, " ").trim() ?? "";
const shown = () => document.body.textContent?.replace(/\s+/g, " ") ?? "";
const button = (name: string) =>
  [...document.querySelectorAll("button")].find(
    (one) => words(one) === name || one.getAttribute("aria-label") === name,
  );
const exportButton = () => button("Export to Excel") ?? button("Exporting…");
const title = () => words(document.querySelector("h1") ?? document.createElement("h1"));
const chip = () => document.querySelector<HTMLElement>('button[aria-haspopup="menu"]');
const menu = () => document.querySelector<HTMLElement>('[role="menu"]');
const menuItems = () => [
  ...(menu()?.querySelectorAll<HTMLElement>('[role="menuitemradio"], [role="menuitem"]') ?? []),
];
const menuItem = (name: string) => menuItems().find((one) => words(one) === name);
const tileValue = (label: string) =>
  [...document.querySelectorAll("section")].find(
    (one) => one.firstElementChild && words(one.firstElementChild) === label,
  )?.children[1] as HTMLElement | undefined;
const banners = () => [
  ...document.querySelectorAll<HTMLElement>('[role="alert"], [role="status"]'),
];
const bannerWith = (text: string) => banners().find((one) => words(one).includes(text));
const isAbove = (first: Element | undefined, second: Element | undefined) =>
  Boolean(
    first && second && first.compareDocumentPosition(second) & Node.DOCUMENT_POSITION_FOLLOWING,
  );

async function press(target: HTMLElement | undefined | null) {
  if (!target) throw new Error("nothing to press");
  act(() => target.click());
  await settle();
}

async function goOffline() {
  online = false;
  act(() => {
    window.dispatchEvent(new Event("offline"));
  });
  await settle();
}

async function reload() {
  await act(async () => {
    await client.invalidateQueries();
  });
  await settle();
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-12-15T18:00:00Z"));
  api.routes.length = 0;
  api.monthAsked.length = 0;
  api.exported.length = 0;
  api.month = monthAnswer();
  api.exportJobs = exportAnswer;
  // Two businesses giving insights and the export; the page shows the first by id (A).
  auth.businesses = { [B]: OWNER, [A]: OWNER };
  online = true;
  vi.spyOn(window.navigator, "onLine", "get").mockImplementation(() => online);
  download.blobs.length = 0;
  download.clicks.length = 0;
  download.freed.length = 0;
  URL.createObjectURL = vi.fn((blob: Blob) => {
    download.blobs.push(blob);
    return "blob:jovi/1";
  });
  URL.revokeObjectURL = vi.fn((url: string) => {
    download.freed.push(url);
  });
  vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (
    this: HTMLAnchorElement,
  ) {
    download.clicks.push({
      name: this.download,
      href: this.getAttribute("href"),
      onPage: this.isConnected,
    });
  });
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  router = undefined;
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

describe("insights page month", () => {
  it('Given the page opens, when it asks the month, then `getMonthInsights` gets the business id and no month, and the title reads the answer\'s month ("November 2026")', async () => {
    api.month = monthAnswer("2026-11");

    await open();

    expect(api.routes[0]).toBe(getMonthInsights);
    expect(api.monthAsked[0]).toEqual({ businessId: A });
    expect(title()).toBe("November 2026");
  });

  it("Given the answer's month 2026-12, when the month chip opens, then it offers December 2026 and the 11 months before it, newest first", async () => {
    api.month = monthAnswer("2026-12");
    await open();

    await press(chip());

    expect(menuItems().map(words)).toEqual([
      "December 2026",
      "November 2026",
      "October 2026",
      "September 2026",
      "August 2026",
      "July 2026",
      "June 2026",
      "May 2026",
      "April 2026",
      "March 2026",
      "February 2026",
      "January 2026",
    ]);
  });

  it('Given the owner picks October 2026, when the month is asked, then `getMonthInsights` gets `month` 2026-10, the title reads "October 2026", and the menu still starts at December 2026', async () => {
    api.month = monthAnswer("2026-12");
    await open();
    await press(chip());

    await press(menuItem("October 2026"));
    await press(chip());

    expect(api.monthAsked.at(-1)).toEqual({ businessId: A, month: "2026-10" });
    expect(title()).toBe("October 2026");
    expect(menuItems().map(words)[0]).toBe("December 2026");
  });
});

describe("insights page export to excel", () => {
  it("Given month 2026-11 in America/Chicago, when Export to Excel is pressed, then `exportJobs` gets `businessId`, `from` 2026-11-01T05:00:00.000Z, `to` 2026-12-01T06:00:00.000Z and `statuses` done and canceled, the same filters as the phone's month list", async () => {
    await open();

    await press(exportButton());

    expect(api.routes).toContain(exportJobs);
    expect(api.exported).toHaveLength(1);
    const body = api.exported[0] ?? {};
    expect(body).toMatchObject({
      businessId: A,
      from: "2026-11-01T05:00:00.000Z",
      to: "2026-12-01T06:00:00.000Z",
    });
    expect([...((body.statuses as string[]) ?? [])].sort()).toEqual(["canceled", "done"]);
  });

  it(`Given an answer of 142 jobs and a total of 1842000, when it arrives, then a file "${PRODUCT_NAME} · Nov 2026 · 142 jobs.xlsx" with the xlsx MIME type and the answer's bytes is downloaded, and the banner reads "Downloaded 142 jobs · $18,420.00"`, async () => {
    await open();

    await press(exportButton());

    expect(download.clicks).toHaveLength(1);
    expect(download.clicks[0]).toMatchObject({
      name: `${PRODUCT_NAME} · Nov 2026 · 142 jobs.xlsx`,
      href: "blob:jovi/1",
    });
    const blob = download.blobs[0];
    expect(blob?.type).toBe(XLSX_MIME_TYPE);
    expect([...new Uint8Array((await blob?.arrayBuffer()) ?? new ArrayBuffer(0))]).toEqual(
      FILE_BYTES,
    );
    expect(bannerWith("Downloaded 142 jobs · $18,420.00")).toBeDefined();
  });

  it("Given a download, when it is done, then the object URL is freed and the link is removed from the page", async () => {
    await open();

    await press(exportButton());
    await settle();

    expect(download.clicks).toHaveLength(1);
    expect(download.freed).toEqual(["blob:jovi/1"]);
    expect(document.querySelector("a[download]")).toBeNull();
  });

  it('Given an export is running, when the page shows, then the button reads "Exporting…" and is off, so a second press asks nothing', async () => {
    api.exportJobs = never;
    await open();

    await press(exportButton());
    const running = button("Exporting…") as HTMLButtonElement | undefined;
    await press(running);

    expect(running).toBeDefined();
    expect(running?.disabled).toBe(true);
    expect(api.exported).toHaveLength(1);
  });

  it('Given the answer 422 `export_too_large` (the list grew past 2,000 after the count), when it arrives, then nothing downloads, the export goes to the queue (B312) and no "Too many jobs to export" banner shows', async () => {
    api.exportJobs = () => failed("export_too_large");
    await open();

    await press(exportButton());

    expect(download.blobs).toEqual([]);
    expect(download.clicks).toEqual([]);
    expect(api.routes.map((route) => (route as { id?: string }).id)).toContain("queueJobsExport");
    expect(bannerWith("Too many jobs to export")).toBeUndefined();
    expect(bannerWith("Building your Excel file")).toBeDefined();
  });

  it('Given another export failure, when it arrives, then nothing downloads and the "Export failed" banner shows with Try again, which asks again with the same filters', async () => {
    api.exportJobs = () => failed("internal");
    await open();
    await press(exportButton());

    const banner = bannerWith("Export failed");
    const retry = [...(banner?.querySelectorAll("button") ?? [])].find(
      (one) => words(one) === "Try again",
    );
    await press(retry);

    expect(download.clicks).toEqual([]);
    expect(banner).toBeDefined();
    expect(api.exported).toHaveLength(2);
    expect(api.exported[1]).toEqual(api.exported[0]);
  });

  it("Given the browser is offline, when the page shows, then Export to Excel is off", async () => {
    online = false;

    await open();
    await press(exportButton());

    expect((exportButton() as HTMLButtonElement | undefined)?.disabled).toBe(true);
    expect(api.exported).toEqual([]);
  });
});

describe("insights page states", () => {
  it('Given the month is loading with nothing held, when the page shows, then five skeleton tiles and "Calculating revenue…" show', async () => {
    api.month = never;

    await open();

    expect(document.querySelectorAll('[data-skeleton="tile"]')).toHaveLength(5);
    expect(shown()).toContain("Calculating revenue…");
  });

  it('Given no job done or canceled in the month, when the page shows, then "No collected revenue in this period" shows with Change date range, which opens the month menu, and Export to Excel stays on', async () => {
    api.month = monthAnswer("2026-11", {
      revenueCents: 0,
      jobsDone: 0,
      jobsCanceled: 0,
      averageCents: null,
      cancelRateBasisPoints: null,
      businessProfitCents: 0,
    });
    await open();
    const empty = shown();

    await press(button("Change date range"));

    expect(empty).toContain("No collected revenue in this period");
    expect(menu()).not.toBeNull();
    expect((exportButton() as HTMLButtonElement | undefined)?.disabled).toBe(false);
  });

  it('Given the month failed to load, when the page shows, then "Reports couldn\'t load" shows with Try again, and Try again asks again', async () => {
    api.month = () => failed("internal");
    await open();
    const before = api.monthAsked.length;

    await press(button("Try again"));

    expect(shown()).toContain("Reports couldn't load");
    expect(api.monthAsked.length).toBeGreaterThan(before);
  });

  it("Given numbers were held, when the browser is offline or the API answers `service_unavailable`, then the offline banner shows above the held numbers", async () => {
    await open();
    await goOffline();
    const offlineBanner = bannerWith("You're offline");
    const heldWhileOffline = tileValue("Revenue");
    const offlineOk = isAbove(offlineBanner, heldWhileOffline);
    online = true;
    act(() => {
      window.dispatchEvent(new Event("online"));
    });
    api.month = () => failed("service_unavailable");

    await reload();

    expect(offlineOk).toBe(true);
    expect(words(heldWhileOffline as HTMLElement)).toBe("$18,420");
    expect(isAbove(bannerWith("You're offline"), tileValue("Revenue"))).toBe(true);
    expect(words(tileValue("Revenue") as HTMLElement)).toBe("$18,420");
  });

  it('Given numbers were held, when a reload fails with another code while online, then a "Couldn\'t refresh" banner shows above them', async () => {
    await open();
    api.month = () => failed("internal");

    await reload();

    const stale = bannerWith("Couldn't refresh");
    expect(stale).toBeDefined();
    expect(isAbove(stale, tileValue("Revenue"))).toBe(true);
    expect(words(tileValue("Revenue") as HTMLElement)).toBe("$18,420");
  });

  it('Given a very large amount, when a tile shows, then the value stays on one line cut with "…"', async () => {
    api.month = monthAnswer("2026-11", { revenueCents: 12_345_678_901_234 });

    await open();

    const value = tileValue("Revenue");
    expect(value).toBeDefined();
    expect(value?.style.whiteSpace).toBe("nowrap");
    expect(value?.style.overflow).toBe("hidden");
    expect(value?.style.textOverflow).toBe("ellipsis");
  });
});

describe("insights page permissions", () => {
  it("Given a person with `analytics.view_all` in two businesses, when the page opens, then it asks the month and exports with the first business by id", async () => {
    await open();

    await press(exportButton());

    expect(api.monthAsked[0]?.businessId).toBe(A);
    expect(api.exported[0]?.businessId).toBe(A);
  });

  it('Given a person with no business giving `analytics.view_all`, when the page shows, then "No access to insights" shows and nothing is asked', async () => {
    auth.businesses = { [A]: ["job.view_all"] };

    await open();
    await settle();

    expect(shown()).toContain("No access to insights");
    expect(api.routes).toEqual([]);
  });

  it("Given business A's numbers are shown, when the business in view changes to B, then A's numbers are not kept while B's load", async () => {
    await open();
    expect(shown()).toContain("$18,420");

    api.month = never;
    auth.businesses = { [B]: ["analytics.view_all"] };
    await open();

    expect(api.monthAsked.at(-1)?.businessId).toBe(B);
    expect(shown()).not.toContain("$18,420");
    expect(shown()).toContain("Calculating revenue…");
  });

  it("Given A's export failed, when the business in view changes to B, then A's banner is gone and B's page cannot send A's export again", async () => {
    api.exportJobs = () => failed("internal");
    await open();
    await press(exportButton());
    expect(bannerWith("Export failed")).toBeDefined();

    auth.businesses = { [B]: OWNER };
    await open();

    expect(api.monthAsked.at(-1)?.businessId).toBe(B);
    expect(bannerWith("Export failed")).toBeUndefined();
    expect(button("Try again")).toBeUndefined();
    expect(api.exported.map((one) => one.businessId)).toEqual([A]);
  });

  it("Given a person with `analytics.view_all` but not both `export.run` and `job.view_all`, when the page shows, then Export to Excel does not show and nothing is exported", async () => {
    for (const actions of [
      ["analytics.view_all"],
      ["analytics.view_all", "export.run"],
      ["analytics.view_all", "job.view_all"],
    ]) {
      auth.businesses = { [A]: actions };
      await open();

      expect(shown(), actions.join()).toContain("$18,420");
      expect(exportButton(), actions.join()).toBeUndefined();
    }
    expect(api.exported).toEqual([]);
  });

  it("Given the month answers 403 or 404, when the page shows, then the held numbers no longer show and the error state shows", async () => {
    for (const code of ["permission_denied", "not_found"]) {
      client.clear();
      api.month = monthAnswer();
      await open();
      expect(shown(), code).toContain("$18,420");

      api.month = () => failed(code);
      await reload();

      expect(shown(), code).not.toContain("$18,420");
      expect(shown(), code).toContain("Reports couldn't load");
    }
  });
});

describe("insights page business change", () => {
  const url = () => router?.state.location;

  it("Given `/insights?month=2026-10` shows business A, when the business in view changes to B, then the URL becomes `/insights` with no `month`", async () => {
    await open("/insights?month=2026-10");
    expect(title()).toBe("October 2026");

    await changeBusinesses({ [B]: OWNER });

    expect(url()?.pathname).toBe("/insights");
    expect(url()?.search).toEqual({});
  });

  it("Given `/insights?month=2026-10` shows business A, when the business in view changes to B, then `getMonthInsights` is never asked for B with month 2026-10, B is asked with no month, and the title reads B's current month", async () => {
    api.month = monthAnswer("2026-11");
    await open("/insights?month=2026-10");

    await changeBusinesses({ [B]: OWNER });

    const askedForB = api.monthAsked.filter((one) => one.businessId === B);
    expect(askedForB).not.toContainEqual({ businessId: B, month: "2026-10" });
    expect(askedForB).toContainEqual({ businessId: B });
    expect(title()).toBe("November 2026");
  });

  it("Given `/insights?month=2026-10` shows business A and its menu is open, when the business in view changes to B, then the menu is shut", async () => {
    await open("/insights?month=2026-10");
    await press(chip());
    expect(menu()).not.toBeNull();

    await changeBusinesses({ [B]: OWNER });

    expect(menu()).toBeNull();
    expect(url()?.search).toEqual({});
  });

  it("Given `/insights` with no `month` shows business A, when the business in view changes to B, then the URL stays `/insights` and B is asked with no month", async () => {
    await open("/insights");

    await changeBusinesses({ [B]: OWNER });

    expect(url()?.pathname).toBe("/insights");
    expect(url()?.search).toEqual({});
    expect(api.monthAsked.filter((one) => one.businessId === B)).toEqual([{ businessId: B }]);
  });

  it("Given B shows after the reset, when the owner picks October 2026 in the month menu, then the URL becomes `/insights?month=2026-10` and B is asked for 2026-10", async () => {
    await open("/insights?month=2026-10");
    await changeBusinesses({ [B]: OWNER });
    const askedBefore = api.monthAsked.length;
    await press(chip());

    await press(menuItem("October 2026"));

    expect(url()?.pathname).toBe("/insights");
    expect(url()?.search).toEqual({ month: "2026-10" });
    expect(api.monthAsked.slice(askedBefore)).toContainEqual({ businessId: B, month: "2026-10" });
    expect(title()).toBe("October 2026");
  });

  it("Given the page opens at `/insights?month=2026-11`, when it shows, then `getMonthInsights` gets month 2026-11 and the URL keeps `month=2026-11`", async () => {
    await open("/insights?month=2026-11");

    expect(api.monthAsked).toContainEqual({ businessId: A, month: "2026-11" });
    expect(url()?.search).toEqual({ month: "2026-11" });
  });

  it('Given `/insights?month=2026-10` shows business A, when the page renders again with A still in view, then the URL keeps `month=2026-10` and the title still reads "October 2026"', async () => {
    await open("/insights?month=2026-10");

    await changeBusinesses({ [B]: OWNER, [A]: OWNER });

    expect(url()?.search).toEqual({ month: "2026-10" });
    expect(title()).toBe("October 2026");
  });

  // B216 (agent-os/specs/2026-12-15-1711-month-first-business): the first id is not a change.
  it('Given the page opens at `/insights?month=2026-11` before the business id is known, when business A\'s id arrives, then the URL keeps `month=2026-11`, `getMonthInsights` gets A with month 2026-11 and the title reads "November 2026"', async () => {
    api.month = monthAnswer("2026-12");
    auth.businesses = {};
    await open("/insights?month=2026-11");

    await changeBusinesses({ [A]: OWNER });

    expect(url()?.search).toEqual({ month: "2026-11" });
    expect(api.monthAsked).toContainEqual({ businessId: A, month: "2026-11" });
    expect(title()).toBe("November 2026");
  });

  it('Given `/insights?month=2026-10` shows business A, when the business id goes to none and then back to A, then the URL keeps `month=2026-10` and the title still reads "October 2026"', async () => {
    await open("/insights?month=2026-10");
    expect(title()).toBe("October 2026");

    await changeBusinesses({});
    await changeBusinesses({ [A]: OWNER });

    expect(url()?.search).toEqual({ month: "2026-10" });
    expect(title()).toBe("October 2026");
  });

  it("Given `/insights?month=2026-10` shows business A, when the business id goes to none and then to B, then the URL becomes `/insights` with no `month` and `getMonthInsights` is never asked for B with month 2026-10", async () => {
    await open("/insights?month=2026-10");

    await changeBusinesses({});
    await changeBusinesses({ [B]: OWNER });

    expect(url()?.pathname).toBe("/insights");
    expect(url()?.search).toEqual({});
    expect(api.monthAsked).not.toContainEqual({ businessId: B, month: "2026-10" });
  });

  it("Given the page opens at `/insights?month=2026-11` before the business id is known, when it shows, then `getMonthInsights` is not asked at all (display only; the API decides, 8.6)", async () => {
    auth.businesses = {};

    await open("/insights?month=2026-11");

    expect(api.monthAsked).toEqual([]);
  });
});

// B213 (agent-os/specs/2026-12-15-1650-history-export-once): the shared export hook keeps one
// run at a time when the month in view changes.
describe("insights page month pick while exporting", () => {
  it('Given an export of the month in view is running, when the owner picks another month, then the button still reads "Exporting…" and is off, and a press asks nothing more', async () => {
    api.exportJobs = never;
    await open();
    await press(exportButton());
    await press(chip());

    await press(menuItem("October 2026"));
    const running = button("Exporting…") as HTMLButtonElement | undefined;
    await press(exportButton());

    expect(title()).toBe("October 2026");
    expect(running).toBeDefined();
    expect(running?.disabled).toBe(true);
    expect(api.exported).toHaveLength(1);
  });
});

// B217 (agent-os/specs/2026-12-15-1726-export-business-change): the shared export hook when the
// business in view changes while an export runs (no new mount, as the real store tells it).
describe("insights page business change while exporting", () => {
  it("Given an export of A's month in view is running, when the business in view changes to B, then B's button is on and a press asks B's month with B's id", async () => {
    api.month = (query) => monthAnswer(query.businessId === B ? "2026-10" : "2026-11")(query);
    api.exportJobs = never;
    await open();
    await press(exportButton());

    await changeBusinesses({ [B]: OWNER });
    const shownButton = button("Export to Excel") as HTMLButtonElement | undefined;
    const onBeforePress = shownButton?.disabled === false;
    await press(shownButton);

    expect(title()).toBe("October 2026");
    expect(onBeforePress).toBe(true);
    expect(api.exported).toHaveLength(2);
    expect(api.exported[1]).toEqual({
      businessId: B,
      from: "2026-10-01T05:00:00.000Z",
      to: "2026-11-01T05:00:00.000Z",
      statuses: ["done", "canceled"],
    });
  });

  it('Given an export for A is running and the business changed to B and back to A, when the button shows, then it reads "Exporting…" and is off, and a press asks nothing more', async () => {
    api.exportJobs = never;
    await open();
    await press(exportButton());
    await changeBusinesses({ [B]: OWNER });

    await changeBusinesses({ [B]: OWNER, [A]: OWNER });
    const running = button("Exporting…") as HTMLButtonElement | undefined;
    await press(exportButton());

    expect(api.monthAsked.at(-1)?.businessId).toBe(A);
    expect(running).toBeDefined();
    expect(running?.disabled).toBe(true);
    expect(api.exported.map((one) => one.businessId)).toEqual([A]);
  });
});

// B266 (spec agent-os/specs/2026-12-18-2201-month-drilldown): the page's bars link to the jobs list
// for the month on screen.
describe("insights page drill links (B266)", () => {
  const hrefs = () =>
    [...document.querySelectorAll<HTMLAnchorElement>("a[href^='/jobs?']")].map((one) =>
      one.getAttribute("href"),
    );

  it("[M1] Given the page shows November 2026, when the revenue trend shows, then each of its six bars links to its own month", async () => {
    await open();

    expect(hrefs()).toEqual(
      expect.arrayContaining(["/jobs?month=2026-06", "/jobs?month=2026-10", "/jobs?month=2026-11"]),
    );
  });

  it("[M1] Given the owner picks October 2026, when the breakdowns show, then the weekday columns link to October", async () => {
    await open();
    await press(chip());

    await press(menuItem("October 2026"));

    expect(hrefs()).toEqual(
      expect.arrayContaining(["/jobs?month=2026-10&weekday=6", "/jobs?month=2026-10&hour=9"]),
    );
    expect(hrefs().some((href) => href?.includes("month=2026-11&weekday"))).toBe(false);
  });
});
