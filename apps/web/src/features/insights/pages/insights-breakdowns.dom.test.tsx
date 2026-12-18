// Spec: agent-os/specs/2026-12-15-1125-month-breakdowns (Web states). The whole This month page
// with its hooks in happy-dom: the breakdowns ask beside the month ask. No network: getApi is a
// fake; the signed in person is a fake.
// Assumed markup: the month chip is a button with aria-haspopup="menu" and one role="menuitemradio"
// (or "menuitem") per month; a loading card has data-skeleton="card"; the failed line's button
// reads "Try again".
import {
  DAY_HOURS,
  getMonthBreakdowns,
  type MonthBreakdowns,
  type MonthNumbers,
  WEEKDAYS,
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
const DANI = "0193b6a0-7c00-7000-8000-0000000000a3";
const CHICAGO = "America/Chicago";

type Answer = { ok: true; value: unknown } | { ok: false; error: { code: string } };

const api = vi.hoisted(() => ({
  routes: [] as unknown[],
  breakdownsAsked: [] as Record<string, unknown>[],
  month: (_query: Record<string, unknown>): unknown => undefined,
  breakdowns: (_query: Record<string, unknown>): unknown => undefined,
}));
vi.mock("../../../api", () => ({
  getApi: () => ({
    call: async (route: { id?: string }, input: Record<string, Record<string, unknown>>) => {
      api.routes.push(route);
      if (route.id === "getMonthInsights") return api.month(input.query ?? {});
      if (route.id === "getMonthBreakdowns") {
        api.breakdownsAsked.push(input.query ?? {});
        return api.breakdowns(input.query ?? {});
      }
      // Tech pay (B235) has its own tests: here a month with no tech line, so its Try again never
      // mixes with the breakdowns'.
      return route.id === "getTechPay"
        ? noTechPay(input.query ?? {})
        : { ok: false, error: { code: "internal" } };
    },
  }),
}));
function noTechPay(query: Record<string, unknown>) {
  return {
    ok: true,
    value: {
      timeZone: "America/Chicago",
      month: typeof query.month === "string" ? query.month : "2026-11",
      techs: [],
      total: { jobsDone: 0, revenueCents: 0, partsPaidBackCents: 0, shareCents: 0 },
    },
  };
}

const auth = vi.hoisted(() => ({ businesses: {} as Record<string, string[]> }));
vi.mock("../../auth", () => ({ useBusinesses: () => auth.businesses }));

const numbers = (): MonthNumbers => ({
  revenueCents: 1842000,
  jobsDone: 142,
  jobsCanceled: 6,
  averageCents: 12972,
  cancelRateBasisPoints: 420,
  businessProfitCents: 987000,
  earningsCents: null,
});

const monthOf = (query: Record<string, unknown>) =>
  typeof query.month === "string" ? query.month : "2026-11";

const monthAnswer = (query: Record<string, unknown>): Answer => ({
  ok: true,
  value: {
    timeZone: CHICAGO,
    month: monthOf(query),
    scope: "business",
    current: numbers(),
    previous: numbers(),
    myMonth: null,
  },
});

/** A breakdowns answer whose one highlight names the business and month it was asked for. */
const breakdownsAnswer = (query: Record<string, unknown>): Answer => {
  const month = monthOf(query);
  const tech = query.businessId === A ? "Dani" : "Bea";
  const value: MonthBreakdowns = {
    timeZone: CHICAGO,
    month,
    scope: "business",
    revenueByMonth: ["2026-06", "2026-07", "2026-08", "2026-09", "2026-10", "2026-11"].map(
      (one) => ({ month: one, revenueCents: 100000 }),
    ),
    bestMonth: "2026-11",
    profitByJobType: [],
    byTech: [{ techId: DANI, name: tech, jobsDone: 58, revenueCents: 754000 }],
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
    highlights: [
      {
        kind: "top_tech",
        techId: DANI,
        name: `${tech} ${month}`,
        revenueCents: 754000,
        jobsDone: 58,
        shareBasisPoints: 4100,
      },
    ],
  };
  return { ok: true, value };
};

const OWNER = ["analytics.view_all", "job.view_all"];

const failed = (code: string) => (): Answer => ({ ok: false, error: { code } });
const never = () => new Promise(() => undefined);

let host: HTMLElement;
let root: Root;
let client: QueryClient;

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
  [...document.querySelectorAll("button")].find((one) => words(one) === name);
const chip = () => document.querySelector<HTMLElement>('button[aria-haspopup="menu"]');
const menuItem = (name: string) =>
  [...document.querySelectorAll<HTMLElement>('[role="menuitemradio"], [role="menuitem"]')].find(
    (one) => words(one) === name,
  );
const asksOfBreakdowns = () => api.routes.filter((route) => route === getMonthBreakdowns).length;

async function press(target: HTMLElement | undefined | null) {
  if (!target) throw new Error("nothing to press");
  act(() => target.click());
  await settle();
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-12-15T18:00:00Z"));
  api.routes.length = 0;
  api.breakdownsAsked.length = 0;
  api.month = monthAnswer;
  api.breakdowns = breakdownsAnswer;
  auth.businesses = { [B]: OWNER, [A]: OWNER };
  vi.spyOn(window.navigator, "onLine", "get").mockImplementation(() => true);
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

describe("insights page breakdowns", () => {
  it("Given the page opens, when it asks the month, then `getMonthBreakdowns` is asked beside it with the same business and no month, and its highlight shows", async () => {
    await open();

    expect(api.breakdownsAsked[0]).toEqual({ businessId: A });
    expect(shown()).toContain("Dani 2026-11 brought in 41% of revenue");
  });

  it("Given the breakdowns are loading, when This month shows its numbers, then three skeleton cards show below the tiles", async () => {
    api.breakdowns = never;

    await open();

    expect(shown()).toContain("$18,420");
    expect(document.querySelectorAll('[data-skeleton="card"]')).toHaveLength(3);
  });

  it('Given the breakdowns failed while the month loaded, when This month shows, then the tiles show and "Breakdowns couldn\'t load" with Try again shows in place of the cards, and Try again asks the breakdowns again', async () => {
    api.breakdowns = failed("internal");
    await open();
    const asked = asksOfBreakdowns();

    api.breakdowns = breakdownsAnswer;
    await press(button("Try again"));

    expect(asked).toBeGreaterThan(0);
    expect(asksOfBreakdowns()).toBe(asked + 1);
    expect(shown()).toContain("Dani 2026-11 brought in 41% of revenue");
    expect(shown()).not.toContain("Breakdowns couldn't load");
  });

  it("Given the breakdowns failed while the month loaded, when This month shows, then the tiles stay and the failed line shows", async () => {
    api.breakdowns = failed("internal");

    await open();

    expect(shown()).toContain("$18,420");
    expect(shown()).toContain("Breakdowns couldn't load");
    expect(button("Try again")).toBeDefined();
  });

  it.each(["permission_denied", "not_found"])(
    "Given the breakdowns answer %s on a reload, when This month shows, then the held breakdowns no longer show",
    async (code) => {
      await open();
      expect(shown()).toContain("Dani 2026-11");

      api.breakdowns = failed(code);
      await act(async () => {
        await client.invalidateQueries();
      });
      await settle();

      expect(shown()).not.toContain("Dani 2026-11");
      expect(shown()).not.toContain("6-month revenue");
    },
  );

  it("Given the owner picks October 2026, when the page asks again, then the breakdowns are asked with the same business and month as the tiles and the old ones are not kept", async () => {
    await open();
    api.breakdowns = never;
    await press(chip());

    await press(menuItem("October 2026"));

    expect(api.breakdownsAsked.at(-1)).toEqual({ businessId: A, month: "2026-10" });
    expect(shown()).not.toContain("Dani 2026-11");
  });

  it("Given the business changes, when the page asks again, then the breakdowns are asked for the new business and the old ones are not kept", async () => {
    await open();
    expect(shown()).toContain("Dani 2026-11");
    api.breakdowns = never;

    auth.businesses = { [B]: OWNER };
    await open();

    expect(api.breakdownsAsked.at(-1)).toEqual({ businessId: B });
    expect(shown()).not.toContain("Dani");
  });
});

// B247 (spec agent-os/specs/2026-12-18-2040-web-breakdown-cards): the four new cards on the whole
// page, with the answer as the API sent it.
describe("insights page breakdown cards (B247)", () => {
  const ownAnswer = (query: Record<string, unknown>): Answer => {
    const answer = breakdownsAnswer(query);
    if (!answer.ok) return answer;
    const value: MonthBreakdowns = {
      ...(answer.value as MonthBreakdowns),
      scope: "own",
      highlights: [],
      byPaymentMethod: [
        { method: "zelle", jobsDone: 2, revenueCents: 30000, collectedByTechsCents: 30000 },
      ],
      byLeadSource: [{ leadSource: "yelp", jobsDone: 2, revenueCents: 30000 }],
      byWeekday: Array.from({ length: WEEKDAYS }, (_, weekday) => ({
        weekday,
        jobsDone: weekday === 2 ? 2 : 0,
        revenueCents: weekday === 2 ? 30000 : 0,
      })),
      byHour: Array.from({ length: DAY_HOURS }, (_, hour) => ({
        hour,
        jobsDone: hour === 14 ? 2 : 0,
        revenueCents: hour === 14 ? 30000 : 0,
      })),
    };
    return { ok: true, value };
  };

  it("Given a tech's own-scope answer (only their jobs, no highlights), when This month shows, then the four cards show the caller's lines only, as the API sent them", async () => {
    api.breakdowns = ownAnswer;

    await open();

    const titles = [...document.querySelectorAll("h2")].map(words);
    const after = titles.indexOf("By technician") + 1;
    expect(titles.slice(after, after + 4)).toEqual([
      "By payment method",
      "By lead source",
      "By weekday",
      "By hour",
    ]);
    expect(shown()).toContain("Zelle · 100%");
    expect(shown()).toContain("Yelp");
    expect(shown()).toContain("Tuesday paid the most");
    expect(shown()).not.toContain("Cash ·");
    expect(shown()).not.toContain("Google");
  });

  it("Given the breakdowns are loading, fail, or the month is empty, when This month shows, then none of the four cards shows (B191 skeletons, failed line or nothing)", async () => {
    api.breakdowns = failed("internal");

    await open();

    expect(shown()).toContain("Breakdowns couldn't load");
    for (const title of ["By payment method", "By lead source", "By weekday", "By hour"]) {
      expect(shown()).not.toContain(title);
    }
  });
});
