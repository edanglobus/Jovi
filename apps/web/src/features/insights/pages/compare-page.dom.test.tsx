// Spec: agent-os/specs/2026-12-15-1050-compare-months (Months, Cards and difference, States,
// Permissions). The whole page with its hooks in happy-dom: what it asks the API, what it shows
// and how it changes the URL. No network: getApi is a fake; the signed in person is a fake.
// Assumed: `ComparePage` reads the URL search with TanStack Router (not tied to one route id, so
// `useSearch({ strict: false })`) and picks months by navigating; here it sits on a small test
// router at `/insights/compare`. Markup: the month chips are buttons with aria-haspopup="menu"
// (A first, then B) whose menu is role="menu" with one role="menuitemradio" per month; "Same month
// last year" is a button with aria-pressed; each card is a <section> whose <h2> is its title
// ("November 2026", "Difference"), with each line a <dt> label and a <dd> value; while loading
// each skeleton card has data-skeleton="card"; banners are the shared Banner.
import { getMonthInsights, type MonthNumbers } from "@jovi/shared";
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
import { ComparePage } from "..";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const A = "0193b6a0-7c00-7000-8000-00000000000a";
const B = "0193b6a0-7c00-7000-8000-00000000000b";

type Answer = { ok: true; value: unknown } | { ok: false; error: { code: string } };

const api = vi.hoisted(() => ({
  routes: [] as unknown[],
  monthAsked: [] as Record<string, unknown>[],
  month: (_query: Record<string, unknown>): unknown => undefined,
}));
vi.mock("../../../api", () => ({
  getApi: () => ({
    call: async (route: { id?: string }, input: Record<string, Record<string, unknown>>) => {
      api.routes.push(route);
      if (route.id === "getMonthInsights") {
        api.monthAsked.push(input.query ?? {});
        return api.month(input.query ?? {});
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

// Design Compare periods, column B.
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
const never = () => new Promise(() => undefined);

let host: HTMLElement;
let root: Root;
let client: QueryClient;
let online = true;
let router: ReturnType<typeof makeRouter>;

function makeRouter(url: string) {
  const top = createRootRoute({ component: Outlet });
  const compare = createRoute({
    getParentRoute: () => top,
    path: "/insights/compare",
    component: ComparePage,
  });
  return createRouter({
    routeTree: top.addChildren([compare]),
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
const chips = () => [...document.querySelectorAll<HTMLElement>('button[aria-haspopup="menu"]')];
const menuItems = () => [
  ...(document
    .querySelector('[role="menu"]')
    ?.querySelectorAll<HTMLElement>('[role="menuitemradio"], [role="menuitem"]') ?? []),
];
const menuItem = (name: string) => menuItems().find((one) => words(one) === name);
const card = (title: string) =>
  [...document.querySelectorAll("section")].find((one) => {
    const heading = one.querySelector("h2");
    return heading !== null && words(heading) === title;
  });
const cardValues = (title: string) =>
  [...(card(title)?.querySelectorAll("dd") ?? [])].map((one) => words(one));
const cardValue = (title: string, label: string) => {
  const labels = [...(card(title)?.querySelectorAll("dt") ?? [])];
  const at = labels.findIndex((one) => words(one) === label);
  return card(title)?.querySelectorAll<HTMLElement>("dd")[at];
};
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
  api.month = monthAnswer("2026-12", { "2025-11": LAST_YEAR, "2026-10": LAST_YEAR });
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

describe("compare page months", () => {
  it("Given `/insights/compare?month=2026-11&with=2025-11`, when the page asks, then `getMonthInsights` gets the business id with month 2026-11 and with month 2025-11", async () => {
    await open("/insights/compare?month=2026-11&with=2025-11");

    expect(api.routes.every((route) => route === getMonthInsights)).toBe(true);
    expect(api.monthAsked).toContainEqual({ businessId: A, month: "2026-11" });
    expect(api.monthAsked).toContainEqual({ businessId: A, month: "2025-11" });
  });

  it("Given `/insights/compare` with no search, when the business's current month is 2026-12, then it compares December 2026 with December 2025", async () => {
    await open("/insights/compare");

    expect(api.monthAsked).toContainEqual({ businessId: A, month: "2025-12" });
    expect(card("December 2026")).toBeDefined();
    expect(card("December 2025")).toBeDefined();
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
    expect(words(card("Difference") as HTMLElement)).toContain("November 2026 vs 2025");
  });
});

describe("compare page states", () => {
  it('Given either month is loading with nothing held, when the page shows, then three skeleton cards and "Calculating revenue…" show', async () => {
    api.month = (query) => (query.month === "2025-11" ? never() : monthAnswer()(query));

    await open();

    expect(document.querySelectorAll('[data-skeleton="card"]')).toHaveLength(3);
    expect(shown()).toContain("Calculating revenue…");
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
    expect(cardValue("November 2026", "Revenue")?.textContent).toBe("$18,420");
  });

  it('Given numbers were held, when a reload fails with another code while online, then a "Couldn\'t refresh" banner shows above them', async () => {
    await open();
    api.month = () => failed("internal");

    await reload();

    const stale = bannerWith("Couldn't refresh");
    expect(stale).toBeDefined();
    expect(isAbove(stale, card("November 2026"))).toBe(true);
    expect(cardValue("November 2026", "Revenue")?.textContent).toBe("$18,420");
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
    expect(shown()).not.toContain("No collected revenue in this period");
  });

  it('Given a very large amount, when a card shows, then the value stays on one line cut with "…"', async () => {
    api.month = monthAnswer("2026-12", { "2026-11": { revenueCents: 12_345_678_901_234 } });

    await open();

    const value = cardValue("November 2026", "Revenue");
    expect(value).toBeDefined();
    expect(value?.style.whiteSpace).toBe("nowrap");
    expect(value?.style.overflow).toBe("hidden");
    expect(value?.style.textOverflow).toBe("ellipsis");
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
    expect(shown()).toContain("Calculating revenue…");
  });

  it("Given either month answers 403 or 404, when the page shows, then the held numbers no longer show and the error state shows", async () => {
    for (const code of ["permission_denied", "not_found"]) {
      client.clear();
      api.month = monthAnswer();
      await open();
      expect(shown(), code).toContain("$18,420");

      api.month = (query) => (query.month === "2025-11" ? failed(code) : monthAnswer()(query));
      await reload();

      expect(shown(), code).not.toContain("$18,420");
      expect(shown(), code).toContain("Reports couldn't load");
    }
  });

  it("Given the compare page, when it shows, then there is no Export to Excel button", async () => {
    auth.businesses = { [A]: ["analytics.view_all", "job.view_all", "export.run"] };

    await open();

    expect(card("November 2026")).toBeDefined();
    expect(button("Export to Excel")).toBeUndefined();
  });
});
