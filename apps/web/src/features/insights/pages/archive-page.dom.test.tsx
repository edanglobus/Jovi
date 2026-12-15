// Spec: agent-os/specs/2026-12-15-1520-monthly-archive-web (Months, Rows, Open a month, States,
// Permissions). The History page and This month with their hooks in happy-dom: what they ask the
// API, what they show and how they change the URL. No network: getApi is a fake; the signed in
// person is a fake. Both pages sit on a small test router (`/insights`, `/insights/history`) whose
// root gives the router's link, as the shell does.
// Assumed: `ArchivePage` reads `year` from the URL search with TanStack Router
// (`useSearch({ strict: false })`) and a chip press navigates. Markup: the title is the page's
// <h1>; each year chip is a button with aria-pressed reading its year or "All time"; the months
// are a <table>, one <tr> per month, its Month cell a link to This month; banners are the shared
// Banner; This month's month chip is a button with aria-haspopup="menu" whose menu is role="menu"
// with one role="menuitemradio" per month.
import {
  type HistoryMonth,
  listHistoryMonths,
  type MonthNumbers,
  monthChoices,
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
  history: (_query: Record<string, unknown>): unknown => undefined,
}));
vi.mock("../../../api", () => ({
  getApi: () => ({
    call: async (route: { id?: string }, input: Record<string, Record<string, unknown>>) => {
      api.routes.push(route);
      if (route.id === "listHistoryMonths") {
        api.historyAsked.push(input);
        return api.history(input.query ?? {});
      }
      if (route.id === "getMonthInsights") {
        api.monthAsked.push(input.query ?? {});
        return monthAnswer(input.query ?? {});
      }
      if (route.id === "getMonthBreakdowns") return noBreakdowns(input.query ?? {});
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
const yearChips = () => [...document.querySelectorAll<HTMLElement>("button[aria-pressed]")];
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
const location = () => router.state.location;
const search = () => location().search as Record<string, unknown>;

/** The value's own element or one around it up to its cell keeps it on one line cut with "…". */
function cutOnOneLine(text: string) {
  const own = [...document.querySelectorAll<HTMLElement>("td, td *")]
    .filter((one) => words(one) === text)
    .at(-1);
  for (let at: HTMLElement | null = own ?? null; at; at = at.parentElement) {
    const { whiteSpace, overflow, textOverflow } = at.style;
    if (whiteSpace === "nowrap" && overflow === "hidden" && textOverflow === "ellipsis")
      return true;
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
  api.history = historyAnswer();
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

      expect(yearChip("2026")?.getAttribute("aria-pressed"), url).toBe("true");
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
      "December 2026",
      "November 2026",
      "October 2026",
      "September 2026",
      "December 2025",
      "November 2025",
    ]);
  });

  it("Given the owner presses the 2025 chip, when the URL changes, then `year` is 2025 and the chip shows pressed", async () => {
    await open("/insights/history");

    await press(yearChip("2025"));

    expect(location().pathname).toBe("/insights/history");
    expect(String(search().year)).toBe("2025");
    expect(yearChip("2025")?.getAttribute("aria-pressed")).toBe("true");
    expect(yearChip("2026")?.getAttribute("aria-pressed")).toBe("false");
    expect(monthRow("December 2025")).toBeDefined();
  });
});

describe("archive page rows", () => {
  it('Given November 2026 with revenue 1842000, profit 987000 and 142 jobs, when its row shows, then it reads "November 2026", "$18,420", "$9,870", "142"', async () => {
    await open();

    const november = cells(monthRow("November 2026"));

    expect(november.slice(0, 4)).toEqual(["November 2026", "$18,420", "$9,870", "142"]);
    expect(november).toContain("Closed");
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

  it('Given `/insights?month=2026-11`, when This month asks, then `getMonthInsights` gets month 2026-11 and the title reads "November 2026"', async () => {
    await open("/insights?month=2026-11");

    expect(api.monthAsked).toContainEqual({ businessId: A, month: "2026-11" });
    expect(title()).toBe("November 2026");
  });

  it("Given This month, when the owner picks October 2026 in the month menu, then the URL becomes `/insights?month=2026-10`", async () => {
    await open("/insights");
    await press(monthChip());

    await press(menuItem("October 2026"));

    expect(location().pathname).toBe("/insights");
    expect(String(search().month)).toBe("2026-10");
    expect(title()).toBe("October 2026");
  });
});

describe("archive page states", () => {
  it('Given the months are loading with nothing held, when the page shows, then the loading state and "Calculating revenue…" show', async () => {
    api.history = never;

    await open();

    expect(title()).toBe("History");
    expect(shown()).toContain("Calculating revenue…");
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
    expect(shown()).toContain("Calculating revenue…");
  });

  it("Given the list answers 403 or 404, when the page shows, then the held months no longer show and the error state shows", async () => {
    for (const code of ["permission_denied", "not_found"]) {
      client.clear();
      api.history = historyAnswer();
      await open();
      expect(shown(), code).toContain("$18,420");

      api.history = () => failed(code);
      await reload();

      expect(shown(), code).not.toContain("$18,420");
      expect(shown(), code).toContain("Reports couldn't load");
    }
  });

  it("Given the History page, when it shows, then there is no Export to Excel button", async () => {
    auth.businesses = { [A]: ["analytics.view_all", "job.view_all", "export.run"] };

    await open();

    expect(monthRow("November 2026")).toBeDefined();
    expect(button("Export to Excel")).toBeUndefined();
  });
});
