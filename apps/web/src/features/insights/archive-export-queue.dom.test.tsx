// Spec: agent-os/specs/2026-12-21-0026-web-big-export-queue (B303). History's Export to Excel
// (B211) with the count read first: above EXPORT_INSTANT_MAX_JOBS the year's filters
// (`archiveExportBody`) go to the queue, and the building banner belongs to the year it was
// asked for (B213). No network: getApi is a fake, the signed in person is a fake, timers are fake.
// Assumed markup as archive-page.dom.test.tsx; the queued button reads "Building file…".
import { type HistoryMonth, monthChoices } from "@jovi/shared";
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
import { type LinkComponent, LinkProvider } from "../ui";
import { ArchivePage } from ".";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const A = "0193b6a0-7c00-7000-8000-00000000000a";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

type Answer = { ok: true; value: unknown } | { ok: false; error: { code: string } };
type Input = Record<string, Record<string, unknown>>;

const api = vi.hoisted(() => ({
  routes: [] as string[],
  searched: [] as Record<string, unknown>[],
  exported: [] as Record<string, unknown>[],
  queued: [] as Record<string, unknown>[],
  count: 2480,
  // B312: the instant export's answer; `export_too_large` when the list grew after the count.
  instantTooLarge: false,
}));
vi.mock("../../api", () => ({
  getApi: () => ({
    call: async (route: { id?: string }, input: Input) => {
      if (route.id) api.routes.push(route.id);
      const answer = route.id ? fakeRoutes[route.id] : undefined;
      return answer ? answer(input ?? {}) : { ok: false, error: { code: "internal" } };
    },
  }),
}));

const month = (id: string): HistoryMonth => ({
  month: id,
  revenueCents: 1500000,
  jobsDone: 120,
  averageCents: 12500,
  businessProfitCents: 800000,
  earningsCents: null,
  settlement: "closed",
});

const fakeRoutes: Record<string, (input: Input) => Answer> = {
  listHistoryMonths: () => ({
    ok: true,
    value: {
      timeZone: "America/Chicago",
      scope: "business",
      years: [
        { year: 2026, revenueCents: 5562000, jobsDone: 2480 },
        { year: 2025, revenueCents: 1900000, jobsDone: 240 },
      ],
      months: [month("2026-12"), month("2026-11"), month("2025-12"), month("2025-11")],
    },
  }),
  getMonthInsights: (input) => ({
    ok: true,
    value: {
      timeZone: "America/Chicago",
      month: typeof input.query?.month === "string" ? input.query.month : "2026-12",
      scope: "business",
      current: null,
      previous: null,
      myMonth: null,
    },
  }),
  getMonthBreakdowns: (input) => {
    const shown = typeof input.query?.month === "string" ? input.query.month : "2026-12";
    return {
      ok: true,
      value: {
        timeZone: "America/Chicago",
        month: shown,
        scope: "business",
        revenueByMonth: monthChoices(shown)
          .slice(0, 6)
          .map((one) => ({ month: one, revenueCents: 0 })),
        bestMonth: null,
        profitByJobType: [],
        byTech: [],
        byPaymentMethod: [],
        byLeadSource: [],
        byWeekday: [],
        byHour: [],
        highlights: [],
      },
    };
  },
  searchJobs: (input) => {
    api.searched.push(input.body ?? {});
    // 2026 holds `api.count` jobs, any other year 240.
    const body = input.body ?? {};
    const jobs = String(body.from ?? "").startsWith("2026") ? api.count : 240;
    return {
      ok: true,
      value: {
        items: [],
        nextCursor: null,
        totals: [{ businessId: body.businessId, jobs, amountCents: jobs * 10000 }],
      },
    };
  },
  exportJobs: (input) => {
    api.exported.push(input.body ?? {});
    if (api.instantTooLarge) return { ok: false, error: { code: "export_too_large" } };
    return {
      ok: true,
      value: {
        fileBase64: "UEsDBA==",
        mimeType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        jobs: 240,
        totals: [{ businessId: A, jobs: 240, amountCents: 2400000 }],
      },
    };
  },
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
          jobs: api.count,
          createdAt: "2026-12-15T18:00:00.000Z",
          readyAt: null,
          expiresAt: null,
        },
      },
    };
  },
  getExport: (input) => ({
    ok: true,
    value: {
      export: {
        id: input.params?.exportId,
        businessId: input.query?.businessId,
        state: "building",
        jobs: api.count,
        createdAt: "2026-12-15T18:00:00.000Z",
        readyAt: null,
        expiresAt: null,
      },
      link: null,
    },
  }),
};

const auth = vi.hoisted(() => ({ businesses: {} as Record<string, string[]> }));
vi.mock("../auth", () => ({ useBusinesses: () => auth.businesses }));

const OWNER = ["analytics.view_all", "job.view_all", "export.run"];

// The year 2026's filters (B211 `archiveExportBody`), America/Chicago.
const YEAR_2026 = {
  businessId: A,
  from: "2026-01-01T06:00:00.000Z",
  to: "2027-01-01T06:00:00.000Z",
  statuses: ["done", "canceled"],
};

let host: HTMLElement;
let root: Root;
let client: QueryClient;
let router: ReturnType<typeof makeRouter>;
let opened = 0;

const RouterLink: LinkComponent = ({ href, ...rest }) => <Link to={href} {...rest} />;

function makeRouter(url: string) {
  const top = createRootRoute({
    component: () => (
      <LinkProvider value={RouterLink}>
        <Outlet />
      </LinkProvider>
    ),
  });
  const history = createRoute({
    getParentRoute: () => top,
    path: "/insights/history",
    component: ArchivePage,
  });
  return createRouter({
    routeTree: top.addChildren([history]),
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
const button = (name: string) =>
  [...document.querySelectorAll<HTMLButtonElement>("button")].find(
    (one) => words(one) === name || one.getAttribute("aria-label") === name,
  );
const exportButton = () =>
  button("Export to Excel") ?? button("Exporting…") ?? button("Building file…");
const yearChip = (name: string) =>
  [...document.querySelectorAll<HTMLElement>("button[aria-pressed]")].find(
    (one) => words(one) === name,
  );
const building = () =>
  [...document.querySelectorAll<HTMLElement>('[role="alert"], [role="status"]')].find((one) =>
    words(one).includes("Building your Excel file"),
  );

async function press(target: HTMLElement | undefined | null) {
  if (!target) throw new Error("nothing to press");
  act(() => target.click());
  await settle();
}

beforeEach(() => {
  vi.useFakeTimers({
    toFake: ["setTimeout", "clearTimeout", "setInterval", "clearInterval", "Date"],
  });
  vi.setSystemTime(new Date("2026-12-15T18:00:00Z"));
  api.routes.length = 0;
  api.searched.length = 0;
  api.exported.length = 0;
  api.queued.length = 0;
  api.count = 2480;
  api.instantTooLarge = false;
  auth.businesses = { [A]: OWNER };
  vi.spyOn(window.navigator, "onLine", "get").mockImplementation(() => true);
  URL.createObjectURL = vi.fn(() => "blob:jovi/1");
  URL.revokeObjectURL = vi.fn();
  const click = HTMLAnchorElement.prototype.click;
  vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (
    this: HTMLAnchorElement,
  ) {
    if (!this.download) return click.call(this);
  });
  client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  router = undefined as unknown as ReturnType<typeof makeRouter>;
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
  client.clear();
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe("big export on History", () => {
  it("WQ4. Given History with year 2026 and 2,480 matching jobs, when the owner presses Export to Excel, then `queueJobsExport` gets the year's filters (`archiveExportBody`)", async () => {
    await open("/insights/history?year=2026");

    await press(exportButton());

    expect(api.searched).toHaveLength(1);
    expect(api.searched[0]).toMatchObject({ ...YEAR_2026, limit: 1 });
    expect(api.queued).toHaveLength(1);
    const { id, ...filters } = api.queued[0] ?? {};
    expect(String(id)).toMatch(UUID);
    expect(filters).toEqual(YEAR_2026);
    expect(api.exported).toEqual([]);
  });

  it("WQ13. Given a queued 2026 export on History, when the owner picks the 2025 chip, then the 2026 banner is not shown and the 2025 export button is on; back on 2026 the building banner shows again", async () => {
    await open("/insights/history?year=2026");
    await press(exportButton());
    expect(building()).toBeDefined();

    await press(yearChip("2025"));
    const on2025 = { banner: building(), buttonOff: button("Export to Excel")?.disabled };
    await press(yearChip("2026"));

    expect(on2025.banner).toBeUndefined();
    expect(on2025.buttonOff).toBe(false);
    expect(building()).toBeDefined();
    expect(button("Building file…")?.disabled).toBe(true);
  });

  it("WQ24. Given an owner without `export.run` in the business, when History shows, then there is no Export to Excel button and no count or queue call (B106 rule)", async () => {
    auth.businesses = { [A]: ["analytics.view_all", "job.view_all"] };

    await open();

    expect(exportButton()).toBeUndefined();
    expect(api.routes).not.toContain("searchJobs");
    expect(api.routes).not.toContain("queueJobsExport");
  });
});

describe("web export, a list that grew past 2,000 goes to the queue (B312, History)", () => {
  it("XL3. Given History with year 2026, a count of 2,000 and `exportJobs` answering 422 `export_too_large`, when the owner presses Export to Excel, then `queueJobsExport` gets the year's filters (`archiveExportBody`)", async () => {
    api.count = 2000;
    api.instantTooLarge = true;
    await open("/insights/history?year=2026");

    await press(exportButton());

    expect(api.exported).toHaveLength(1);
    expect(api.exported[0]).toMatchObject(YEAR_2026);
    expect(api.queued).toHaveLength(1);
    const { id, ...filters } = api.queued[0] ?? {};
    expect(String(id)).toMatch(UUID);
    expect(filters).toEqual(YEAR_2026);
    expect(building()).toBeDefined();
  });
});
