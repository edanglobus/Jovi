// Spec: agent-os/specs/2026-12-15-1050-compare-months (Months, Cards and difference, States,
// Permissions). The whole page with its hooks in happy-dom: what it asks the API, what it shows
// and how it changes the URL. No network: getApi is a fake; the signed in person is a fake.
// Assumed: `ComparePage` reads the URL search with TanStack Router (not tied to one route id, so
// `useSearch({ strict: false })`) and picks months by navigating; here it sits on a small test
// router at `/insights/compare`. Markup: the month chips are buttons with aria-haspopup="menu"
// (A first, then B) whose menu is role="menu" with one role="menuitemradio" per month; "Same month
// last year" is a button with aria-pressed; each card is a <section> whose <h2> is its title
// ("November 2026", "Difference"), with each line an <li>: its label, then its value; while loading
// each skeleton card has data-skeleton="card"; banners are the shared Banner.
// B239 (agent-os/specs/2026-12-18-2130-compare-export): Export to Excel is a button in the page's
// <header> reading "Export to Excel" ("Exporting…" while it runs), `disabled` when off; Full year
// is a link (<a>) reading "Full year" after the Same month last year chip.
import { exportCompare, getMonthInsights, type MonthNumbers, XLSX_MIME_TYPE } from "@jovi/shared";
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
import { compared } from "../../../../test/insights-page.fake";
import { type LinkComponent, LinkProvider } from "../../ui";
import { ComparePage } from "..";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const A = "0193b6a0-7c00-7000-8000-00000000000a";
const B = "0193b6a0-7c00-7000-8000-00000000000b";

type Answer = { ok: true; value: unknown } | { ok: false; error: { code: string } };

const api = vi.hoisted(() => ({
  routes: [] as unknown[],
  monthAsked: [] as Record<string, unknown>[],
  compared: [] as Record<string, unknown>[],
  month: (_query: Record<string, unknown>): unknown => undefined,
  exportCompare: (_body: Record<string, unknown>): unknown => undefined,
}));
vi.mock("../../../api", () => ({
  getApi: () => ({
    call: async (route: { id?: string }, input: Record<string, Record<string, unknown>>) => {
      api.routes.push(route);
      if (route.id === "getMonthInsights") {
        api.monthAsked.push(input.query ?? {});
        return api.month(input.query ?? {});
      }
      if (route.id === "exportCompare") {
        api.compared.push(input.body ?? {});
        return api.exportCompare(input.body ?? {});
      }
      return { ok: false, error: { code: "internal" } };
    },
  }),
}));
const auth = vi.hoisted(() => ({ businesses: {} as Record<string, string[]> }));
vi.mock("../../auth", () => ({ useBusinesses: () => auth.businesses }));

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

// Design Compare months, column B.
const LAST_YEAR: Partial<MonthNumbers> = {
  revenueCents: 1295000,
  businessProfitCents: 661000,
  jobsDone: 104,
  averageCents: 12500,
  cancelRateBasisPoints: 590,
};

/** The month answer: the asked month, else `current`; `byMonth` sets a month's numbers. */
const monthAnswer =
  (current = "2026-12", byMonth: Record<string, Partial<MonthNumbers>> = {}) =>
  (query: Record<string, unknown>): Answer => {
    const month = typeof query.month === "string" ? query.month : current;
    return {
      ok: true,
      value: {
        timeZone: "America/Chicago",
        month,
        scope: "business",
        current: numbers(byMonth[month] ?? {}),
        previous: numbers(),
        myMonth: null,
      },
    };
  };

const failed = (code: string): Answer => ({ ok: false, error: { code } });

// Sees insights, every job and may export: what the export button needs (8.6, F12).
const OWNER = ["analytics.view_all", "job.view_all", "export.run"];

const compareAnswer = (): Answer => ({
  ok: true,
  value: {
    fileBase64: "UEsDBA==",
    mimeType: XLSX_MIME_TYPE,
    month: "2026-11",
    with: "2025-11",
    jobs: 246,
    totals: [{ businessId: A, jobs: 246, amountCents: 3137000 }],
  },
});
const never = () => new Promise(() => undefined);

let host: HTMLElement;
let root: Root;
let client: QueryClient;
let online = true;
let router: ReturnType<typeof makeRouter>;

// The router's link, as the shell gives it, so Full year moves through the router.
const RouterLink: LinkComponent = ({ href, ...rest }) => <Link to={href} {...rest} />;

function makeRouter(url: string) {
  const top = createRootRoute({
    component: () => (
      <LinkProvider value={RouterLink}>
        <Outlet />
      </LinkProvider>
    ),
  });
  const compare = createRoute({
    getParentRoute: () => top,
    path: "/insights/compare",
    component: ComparePage,
  });
  // Where Full year leads (B239); the archive page has its own tests.
  const archive = createRoute({
    getParentRoute: () => top,
    path: "/insights/history",
    component: () => null,
  });
  return createRouter({
    routeTree: top.addChildren([compare, archive]),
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

async function open(url = "/insights/compare?month=2026-11&with=2025-11") {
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
const button = (name: string) =>
  [...document.querySelectorAll("button")].find(
    (one) => words(one) === name || one.getAttribute("aria-label") === name,
  );
const exportButton = () =>
  (button("Export to Excel") ?? button("Exporting…")) as HTMLButtonElement | undefined;
const fullYear = () =>
  [...document.querySelectorAll<HTMLAnchorElement>("a")].find((one) => words(one) === "Full year");
const chips = () => [...document.querySelectorAll<HTMLElement>('button[aria-haspopup="menu"]')];
const menuItems = () => [
  ...(document
    .querySelector('[role="menu"]')
    ?.querySelectorAll<HTMLElement>('[role="menuitemradio"], [role="menuitem"]') ?? []),
];
const menuItem = (name: string) => menuItems().find((one) => words(one) === name);
/** A month's or the difference's column head. */
const card = (title: string) =>
  [...document.querySelectorAll('th[scope="col"]')].find(
    (one) => one.querySelector("span")?.textContent === title,
  );
const cardValues = (title: string) => compared(title).map(([, cell]) => words(cell));
const cardValue = (title: string, label: string) =>
  compared(title).find(([one]) => one === label)?.[1];
const banners = () => [
  ...document.querySelectorAll<HTMLElement>('[role="alert"], [role="status"]'),
];
const bannerWith = (text: string) => banners().find((one) => words(one).includes(text));
const isAbove = (first: Element | undefined, second: Element | undefined) =>
  Boolean(
    first && second && first.compareDocumentPosition(second) & Node.DOCUMENT_POSITION_FOLLOWING,
  );
const search = () => router.state.location.search as Record<string, unknown>;
const asked = (month: string) => api.monthAsked.filter((one) => one.month === month).length;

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
  api.monthAsked.length = 0;
  api.compared.length = 0;
  api.exportCompare = compareAnswer;
  api.month = monthAnswer("2026-12", { "2025-11": LAST_YEAR, "2026-10": LAST_YEAR });
  // Two businesses giving insights; the page shows the first by id (A).
  auth.businesses = { [B]: ["analytics.view_all"], [A]: ["analytics.view_all"] };
  online = true;
  vi.spyOn(window.navigator, "onLine", "get").mockImplementation(() => online);
  // The download itself is caught: no blob URL or download click reaches happy-dom. Other links
  // (Full year) still move through the router.
  URL.createObjectURL = vi.fn(() => "blob:jovi/1");
  URL.revokeObjectURL = vi.fn();
  const click = HTMLAnchorElement.prototype.click;
  vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (
    this: HTMLAnchorElement,
  ) {
    if (!this.download) click.call(this);
  });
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

describe("compare page months", () => {
  it("Given `/insights/compare?month=2026-11&with=2025-11`, when the page asks, then `getMonthInsights` gets the business id with month 2026-11 and with month 2025-11", async () => {
    await open("/insights/compare?month=2026-11&with=2025-11");

    expect(api.routes.every((route) => route === getMonthInsights)).toBe(true);
    expect(api.monthAsked).toContainEqual({ businessId: A, month: "2026-11" });
    expect(api.monthAsked).toContainEqual({ businessId: A, month: "2025-11" });
  });

  it("Given `/insights/compare` with no search, when the business's current month is 2026-12, then it compares December 2026 with November 2026 (B1020)", async () => {
    await open("/insights/compare");

    expect(api.monthAsked).toContainEqual({ businessId: A, month: "2026-11" });
    expect(card("December 2026")).toBeDefined();
    expect(card("November 2026")).toBeDefined();
  });

  it("Given the business's current month 2026-12, when a month chip opens, then it offers December 2026 and the 23 months before it, newest first", async () => {
    await open();

    await press(chips()[1]);

    const offered = menuItems().map(words);
    expect(offered).toHaveLength(24);
    expect(offered.slice(0, 2)).toEqual(["December 2026", "November 2026"]);
    expect(offered.at(-1)).toBe("January 2025");
  });

  it('Given the owner picks October 2026 in the B chip, when the URL changes, then `with` is 2026-10 and B\'s card reads "October 2026"', async () => {
    await open("/insights/compare?month=2026-11&with=2025-11");
    await press(chips()[1]);

    await press(menuItem("October 2026"));

    expect(String(search().with)).toBe("2026-10");
    expect(String(search().month)).toBe("2026-11");
    expect(card("October 2026")).toBeDefined();
    expect(api.monthAsked).toContainEqual({ businessId: A, month: "2026-10" });
  });

  it("Given A is November 2026 and B October 2026, when Same month last year is pressed, then `with` becomes 2025-11 and the chip shows pressed", async () => {
    await open("/insights/compare?month=2026-11&with=2026-10");
    const before = button("Same month last year")?.getAttribute("aria-pressed");

    await press(button("Same month last year"));

    expect(before).toBe("false");
    expect(String(search().with)).toBe("2025-11");
    expect(button("Same month last year")?.getAttribute("aria-pressed")).toBe("true");
  });
});

describe("compare page cards", () => {
  it('Given A revenue 1842000, profit 987000, 142 jobs, average 12972, cancel rate 420, when card A shows, then it reads "$18,420", "$9,870", "142", "$130", "4.2%" under "November 2026"', async () => {
    await open();

    const values = cardValues("November 2026");

    expect(values).toEqual(["$18,420", "$9,870", "142", "$130", "4.2%"]);
  });

  it('Given B revenue 1295000, profit 661000, 104 jobs, average 12500, cancel rate 590, when the Difference shows, then it reads "+42%", "+49%", "+38", "+$5", "−1.7 pt", all as good news', async () => {
    await open();

    const values = cardValues("Difference");

    expect(values).toEqual(["+42%", "+49%", "+38", "+$5", "−1.7 pt"]);
    expect(document.querySelector("table")?.getAttribute("aria-label")).toBe(
      "November 2026 vs 2025",
    );
  });
});

describe("compare page states", () => {
  // Spec: agent-os/specs/2026-12-27-2350-dashboard-and-insights
  it("Given the month that runs is compared, then a line says it isn't over yet; given two past months, no line", async () => {
    await open("/insights/compare?month=2026-12&with=2026-11");
    const running = shown();
    router = undefined as unknown as ReturnType<typeof makeRouter>;

    await open("/insights/compare?month=2026-11&with=2026-10");

    expect(running).toContain("December 2026 isn't over yet.");
    expect(shown()).not.toContain("isn't over yet");
  });

  it('Given either month is loading with nothing held, when the page shows, then a skeleton card and "Adding up your numbers…" show', async () => {
    api.month = (query) => (query.month === "2025-11" ? never() : monthAnswer()(query));

    await open();

    expect(document.querySelectorAll('[data-skeleton="card"]')).toHaveLength(1);
    expect(shown()).toContain("Adding up your numbers…");
  });

  it('Given either month failed, when the page shows, then "Reports couldn\'t load" shows with Try again, and Try again asks both months again', async () => {
    api.month = (query) => (query.month === "2025-11" ? failed("internal") : monthAnswer()(query));
    await open();
    const before = { a: asked("2026-11"), b: asked("2025-11") };

    await press(button("Try again"));

    expect(shown()).toContain("Reports couldn't load");
    expect(asked("2026-11")).toBeGreaterThan(before.a);
    expect(asked("2025-11")).toBeGreaterThan(before.b);
  });

  it("Given numbers were held, when the browser is offline or the API answers `service_unavailable`, then the offline banner shows above them", async () => {
    await open();
    online = false;
    act(() => {
      window.dispatchEvent(new Event("offline"));
    });
    await settle();
    const offlineOk = isAbove(bannerWith("You're offline"), card("November 2026"));
    online = true;
    act(() => {
      window.dispatchEvent(new Event("online"));
    });
    api.month = () => failed("service_unavailable");

    await reload();

    expect(offlineOk).toBe(true);
    expect(isAbove(bannerWith("You're offline"), card("November 2026"))).toBe(true);
    expect(cardValue("November 2026", "Charged")?.textContent).toBe("$18,420");
  });

  it('Given numbers were held, when a reload fails with another code while online, then a "Couldn\'t refresh" banner shows above them', async () => {
    await open();
    api.month = () => failed("internal");

    await reload();

    const stale = bannerWith("Couldn't refresh");
    expect(stale).toBeDefined();
    expect(isAbove(stale, card("November 2026"))).toBe(true);
    expect(cardValue("November 2026", "Charged")?.textContent).toBe("$18,420");
  });

  it('Given a month with no jobs, when its card shows, then it reads "$0" and "0" with "—" for average and cancel rate, not an empty state', async () => {
    api.month = monthAnswer("2026-12", {
      "2025-11": {
        revenueCents: 0,
        businessProfitCents: 0,
        jobsDone: 0,
        jobsCanceled: 0,
        averageCents: null,
        cancelRateBasisPoints: null,
      },
    });

    await open();

    expect(cardValues("November 2025")).toEqual(["$0", "$0", "0", "—", "—"]);
    expect(shown()).not.toContain("Nothing collected in this period");
    expect(shown()).toContain("No jobs in November 2025.");
  });

  it('Given a very large amount, when a card shows, then the value stays on one line cut with "…"', async () => {
    api.month = monthAnswer("2026-12", { "2026-11": { revenueCents: 12_345_678_901_234 } });

    await open();

    const value = cardValue("November 2026", "Charged");
    expect(value).toBeDefined();
    // `truncate`: one line, hidden overflow, "…".
    expect(value?.classList.contains("truncate")).toBe(true);
  });
});

describe("compare page permissions", () => {
  it("Given a person with `analytics.view_all` in two businesses, when the page opens, then both months are asked with the first business by id", async () => {
    await open();

    const businesses = new Set(api.monthAsked.map((one) => one.businessId));

    expect(asked("2026-11")).toBeGreaterThan(0);
    expect(asked("2025-11")).toBeGreaterThan(0);
    expect([...businesses]).toEqual([A]);
  });

  it('Given a person with no business giving `analytics.view_all`, when the page shows, then "No access to insights" shows and nothing is asked', async () => {
    auth.businesses = { [A]: ["job.view_all"] };

    await open();

    expect(shown()).toContain("No access to insights");
    expect(api.routes).toEqual([]);
  });

  it("Given business A's months are shown, when the business in view changes to B, then A's numbers are not kept while B's load", async () => {
    await open();
    expect(shown()).toContain("$18,420");

    api.month = never;
    auth.businesses = { [B]: ["analytics.view_all"] };
    await open();

    expect(api.monthAsked.at(-1)?.businessId).toBe(B);
    expect(shown()).not.toContain("$18,420");
    expect(shown()).toContain("Adding up your numbers…");
  });

  it("Given either month answers 403, 404 or no business, then a 500, when the page shows, then the held numbers no longer show and the error state shows", async () => {
    for (const code of ["permission_denied", "not_found", "no_business"]) {
      client.clear();
      api.month = monthAnswer();
      await open();
      expect(shown(), code).toContain("$18,420");

      api.month = (query) => (query.month === "2025-11" ? failed(code) : monthAnswer()(query));
      await reload();

      expect(shown(), code).not.toContain("$18,420");
      expect(shown(), code).toContain("Reports couldn't load");

      api.month = () => failed("internal");
      await reload();

      expect(shown(), code).not.toContain("$18,420");
    }
  });
});

describe("compare page export to excel", () => {
  it("CE11. Given the owner may export (`export.run` and `job.view_all`), when Compare shows, then Export to Excel shows in the page header; without either, it does not show", async () => {
    auth.businesses = { [A]: OWNER };
    await open();
    const inHeader = document.querySelector("header")?.contains(exportButton() ?? null);
    const shownFor: Record<string, boolean> = {};

    for (const [name, actions] of [
      ["no export.run", ["analytics.view_all", "job.view_all"]],
      ["no job.view_all", ["analytics.view_all", "export.run"]],
    ] as const) {
      auth.businesses = { [A]: [...actions] };
      await open();
      shownFor[name] = exportButton() !== undefined;
    }

    expect(inHeader).toBe(true);
    expect(shownFor).toEqual({ "no export.run": false, "no job.view_all": false });
  });

  it('CE12. Given months 2026-11 and 2025-11, when Export to Excel is pressed, then `exportCompare` gets the business id and both months, and the banner reads "Downloaded 246 jobs, $31,370.00"', async () => {
    auth.businesses = { [A]: OWNER };
    await open("/insights/compare?month=2026-11&with=2025-11");

    await press(exportButton());

    expect(api.routes).toContain(exportCompare);
    expect(api.compared).toEqual([{ businessId: A, month: "2026-11", with: "2025-11" }]);
    expect(bannerWith("Downloaded 246 jobs, $31,370.00")).toBeDefined();
  });

  it('CE13. Given an export is running, when the page shows, then the button reads "Exporting…" and is off, and a second press starts no second run', async () => {
    auth.businesses = { [A]: OWNER };
    api.exportCompare = never;
    await open();

    await press(exportButton());
    const running = button("Exporting…") as HTMLButtonElement | undefined;
    await press(running);

    expect(running?.disabled).toBe(true);
    expect(api.compared).toHaveLength(1);
  });

  it('CE14. Given the export failed, when the page shows, then the "Export failed" banner shows with Try again, which asks again with the same months', async () => {
    auth.businesses = { [A]: OWNER };
    api.exportCompare = () => failed("internal");
    await open();
    await press(exportButton());

    const banner = bannerWith("Export failed");
    const again = [...(banner?.querySelectorAll("button") ?? [])].find(
      (one) => words(one) === "Try again",
    );
    await press(again);

    expect(banner).toBeDefined();
    expect(api.compared).toHaveLength(2);
    expect(api.compared[1]).toEqual(api.compared[0]);
  });

  it('CE14. Given the export answered 422, when the page shows, then the "Too many jobs" banner shows without Try again', async () => {
    auth.businesses = { [A]: OWNER };
    api.exportCompare = () => failed("export_too_large");
    await open();

    await press(exportButton());

    const banner = bannerWith("Too many jobs");
    expect(banner).toBeDefined();
    expect([...(banner?.querySelectorAll("button") ?? [])].map(words)).not.toContain("Try again");
  });

  it("XL8. Given Compare and `exportCompare` answering 422 `export_too_large`, when shown, then the banner names the 10,000 limit and nothing is queued (Compare has no queue)", async () => {
    auth.businesses = { [A]: OWNER };
    api.exportCompare = () => failed("export_too_large");
    await open();

    await press(exportButton());

    const banner = bannerWith("Too many jobs to export");
    expect(banner).toBeDefined();
    expect(words(banner as HTMLElement)).toContain("One file holds up to 10,000 jobs.");
    const ids = api.routes.map((route) => (route as { id?: string }).id);
    expect(ids).not.toContain("queueJobsExport");
    expect(ids).not.toContain("searchJobs");
    expect(api.compared).toHaveLength(1);
  });

  it("CE15. Given the browser is offline, when the page shows, then Export to Excel is off", async () => {
    auth.businesses = { [A]: OWNER };
    online = false;

    await open();
    await press(exportButton());

    expect(exportButton()?.disabled).toBe(true);
    expect(api.compared).toEqual([]);
  });

  it("CE15. Given the page is loading, when it shows, then Export to Excel is off", async () => {
    auth.businesses = { [A]: OWNER };
    api.month = (query) => (query.month === "2025-11" ? never() : monthAnswer()(query));

    await open();

    expect(exportButton()?.disabled).toBe(true);
  });

  it("CE15. Given both months are the same, when the page shows, then Export to Excel is off", async () => {
    auth.businesses = { [A]: OWNER };

    await open("/insights/compare?month=2026-11&with=2026-11");
    await press(exportButton());

    expect(exportButton()?.disabled).toBe(true);
    expect(api.compared).toEqual([]);
  });
});

describe("compare page full year", () => {
  // Spec: agent-os/specs/2026-12-27-0140-web-getting-around (Breadcrumbs).
  it("Given Compare on November, then it says Insights / Compare months and Insights opens on November", async () => {
    await open("/insights/compare?month=2026-11&with=2025-11");

    const crumb = document.querySelector('nav[aria-label="Breadcrumb"]');

    expect(crumb?.textContent).toBe("Insights / Compare months");
    expect(crumb?.querySelector("a")?.getAttribute("href")).toBe("/insights?month=2026-11");
  });

  it('CE17. Given month A is 2026-11, when the chips show, then a "Full year" chip shows after "Same month last year", is never pressed, and links to "/insights/history?year=2026"', async () => {
    await open("/insights/compare?month=2026-11&with=2025-11");

    const link = fullYear();

    expect(link?.getAttribute("href")).toBe("/insights/history?year=2026");
    expect(isAbove(button("Same month last year"), link)).toBe(true);
    expect(link?.getAttribute("aria-pressed")).not.toBe("true");
    expect(link?.getAttribute("aria-current")).toBeNull();
  });

  it("CE18. Given month A is 2025-03 and B is 2026-03, when Full year is pressed, then the archive opens at year 2025", async () => {
    await open("/insights/compare?month=2025-03&with=2026-03");

    await press(fullYear());

    expect(router.state.location.pathname).toBe("/insights/history");
    expect(String(search().year)).toBe("2025");
  });
});
