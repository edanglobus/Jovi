// Spec: agent-os/specs/2026-12-21-0026-web-big-export-queue (B303). This month's Export to Excel
// with the count read first: at or under EXPORT_INSTANT_MAX_JOBS the B106 export, above it the
// queue, a building banner and a poll of `getExport` every EXPORT_POLL_MS (10 s) while the tab is
// visible. No network: getApi is a fake, the signed in person is a small store (B212), timers are
// fake. Assumed markup as insights-page.dom.test.tsx; the queued button reads "Building file…".
// WQ8 mounts the page in the AppShell with the Notifications panel open (bell
// aria-label="Notifications"), so "the list is read again" is seen as a new `listNotifications`.
import { EXPORT_INSTANT_MAX_JOBS, monthChoices, XLSX_MIME_TYPE } from "@jovi/shared";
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
import { finishedValue, novemberOf142 } from "../../../test/owner-insights.fake";
import { AppShell } from "../shell";
import { InsightsPage } from ".";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const A = "0193b6a0-7c00-7000-8000-00000000000a";
const B = "0193b6a0-7c00-7000-8000-00000000000b";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const POLL_MS = 10_000;

type Answer = { ok: true; value: unknown } | { ok: false; error: { code: string } };
type Input = Record<string, Record<string, unknown>>;

const api = vi.hoisted(() => ({
  searched: [] as Record<string, unknown>[],
  exported: [] as Record<string, unknown>[],
  queued: [] as Record<string, unknown>[],
  polled: [] as { exportId: unknown; businessId: unknown }[],
  listed: 0,
  count: (_body: Record<string, unknown>): unknown => undefined,
  instant: (_body: Record<string, unknown>): unknown => undefined,
  queue: (_body: Record<string, unknown>): unknown => undefined,
  getExport: (_exportId: string, _businessId: string): unknown => undefined,
}));
vi.mock("../../api", () => ({
  getApi: () => ({
    call: async (route: { id?: string }, input: Input) => {
      const answer = route.id ? fakeRoutes[route.id] : undefined;
      return answer ? answer(input ?? {}) : { ok: false, error: { code: "internal" } };
    },
  }),
}));

/** The fake API's answer per route id; each keeps what it was asked. */
const fakeRoutes: Record<string, (input: Input) => unknown> = {
  // What This month asks since B460; the two under it are what it asked before.
  getOwnerInsights: ({ query }) => ({
    ok: true,
    value: finishedValue(typeof query?.month === "string" ? query.month : "2026-11", novemberOf142),
  }),
  getMonthInsights: (input) => monthAnswer(input.query ?? {}),
  getMonthBreakdowns: (input) => noBreakdowns(input.query ?? {}),
  getTechPay: (input) => ({
    ok: true,
    value: {
      timeZone: "America/Chicago",
      month: typeof input.query?.month === "string" ? input.query.month : "2026-11",
      techs: [],
      total: { jobsDone: 0, revenueCents: 0, partsPaidBackCents: 0, shareCents: 0 },
    },
  }),
  searchJobs: (input) => {
    api.searched.push(input.body ?? {});
    return api.count(input.body ?? {});
  },
  exportJobs: (input) => {
    api.exported.push(input.body ?? {});
    return api.instant(input.body ?? {});
  },
  queueJobsExport: (input) => {
    api.queued.push(input.body ?? {});
    return api.queue(input.body ?? {});
  },
  getExport: (input) => {
    const exportId = String(input.params?.exportId);
    const businessId = String(input.query?.businessId);
    api.polled.push({ exportId, businessId });
    return api.getExport(exportId, businessId);
  },
  listNotifications: () => {
    api.listed += 1;
    return { ok: true, value: { items: [], nextCursor: null } };
  },
};

function monthAnswer(query: Record<string, unknown>): Answer {
  const numbers = {
    revenueCents: 1842000,
    jobsDone: 142,
    jobsCanceled: 6,
    averageCents: 12972,
    cancelRateBasisPoints: 420,
    businessProfitCents: 987000,
    earningsCents: null,
  };
  return {
    ok: true,
    value: {
      timeZone: "America/Chicago",
      month: typeof query.month === "string" ? query.month : "2026-11",
      scope: "business",
      current: numbers,
      previous: numbers,
      myMonth: null,
    },
  };
}

function noBreakdowns(query: Record<string, unknown>): Answer {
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
      byPaymentMethod: [],
      byLeadSource: [],
      byWeekday: Array.from({ length: 7 }, (_, weekday) => ({
        weekday,
        jobsDone: 0,
        revenueCents: 0,
      })),
      byHour: Array.from({ length: 24 }, (_, hour) => ({ hour, jobsDone: 0, revenueCents: 0 })),
      highlights: [],
    },
  };
}

/** The count read's answer: `jobs` matching in the asked business, one page of `limit` 1. */
const countOf =
  (jobs: number) =>
  (body: Record<string, unknown>): Answer => ({
    ok: true,
    value: {
      items: [],
      nextCursor: jobs > 1 ? "next" : null,
      totals: [{ businessId: body.businessId, jobs, amountCents: jobs * 10000 }],
    },
  });

const saved = (
  id: string,
  businessId: string,
  state: "building" | "ready" | "failed" | "expired",
) => ({
  id,
  businessId,
  state,
  jobs: 2480,
  createdAt: "2026-12-15T18:00:00.000Z",
  readyAt: state === "ready" ? "2026-12-15T18:03:00.000Z" : null,
  expiresAt: state === "ready" ? "2026-12-22T18:03:00.000Z" : null,
});

/** The queue's 202: the saved export, building. */
const queuedAnswer = (body: Record<string, unknown>): Answer => ({
  ok: true,
  value: { export: saved(String(body.id), String(body.businessId), "building") },
});

const exportIn =
  (state: "building" | "ready" | "failed" | "expired") =>
  (exportId: string, businessId: string): Answer => ({
    ok: true,
    value: {
      export: saved(exportId, businessId, state),
      link:
        state === "ready"
          ? { url: "https://files.test/x.xlsx", expiresAt: "2026-12-15T18:08:00.000Z" }
          : null,
    },
  });

const failed = (code: string): Answer => ({ ok: false, error: { code } });

/** The instant export's 200: a file of 142 jobs. */
const fileAnswer = (): Answer => ({
  ok: true,
  value: {
    fileBase64: "UEsDBA==",
    mimeType: XLSX_MIME_TYPE,
    jobs: 142,
    totals: [{ businessId: A, jobs: 142, amountCents: 1842000 }],
  },
});

// The month's filters (B106 `exportBody`): November 2026 in America/Chicago, done and canceled.
const MONTH_FILTERS = {
  businessId: A,
  from: "2026-11-01T05:00:00.000Z",
  to: "2026-12-01T06:00:00.000Z",
  statuses: ["done", "canceled"],
};

const OWNER = ["analytics.view_all", "job.view_all", "export.run"];

// The signed in person's businesses as a small store: `changeBusinesses` tells the shown page
// without mounting it again (B212).
const auth = vi.hoisted(() => ({
  businesses: {} as Record<string, string[]>,
  listeners: new Set<() => void>(),
}));
vi.mock("../auth", async () => {
  const { useSyncExternalStore } = await import("react");
  const subscribe = (listener: () => void) => {
    auth.listeners.add(listener);
    return () => auth.listeners.delete(listener);
  };
  return {
    useBusinesses: () => useSyncExternalStore(subscribe, () => auth.businesses),
    useUserId: () => null,
    getWebAuth: () => ({ liveJobs: undefined }),
  };
});

let host: HTMLElement;
let root: Root;
let client: QueryClient;
let online = true;
let visibility: DocumentVisibilityState = "visible";
let router: ReturnType<typeof makeRouter> | undefined;
let opened = 0;

function makeRouter(url: string, inShell: boolean) {
  const top = createRootRoute({
    component: () =>
      inShell ? (
        <AppShell pathname="/insights" businesses={auth.businesses as never}>
          <Outlet />
        </AppShell>
      ) : (
        <Outlet />
      ),
  });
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

const settle = async () => {
  for (let i = 0; i < 5; i += 1) {
    await act(async () => {
      await vi.advanceTimersByTimeAsync(5);
    });
  }
};

/** Mounts the page (again, on a later call: a remount). */
async function open(inShell = false) {
  router ??= makeRouter("/insights", inShell);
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

/** Lets `ms` of time pass in poll-sized steps, so each poll's answer lands. */
async function wait(ms: number) {
  for (let left = ms; left > 0; left -= POLL_MS) {
    await act(async () => {
      await vi.advanceTimersByTimeAsync(Math.min(POLL_MS, left));
    });
    await settle();
  }
}

const words = (one: Element) => one.textContent?.replace(/\s+/g, " ").trim() ?? "";
const button = (name: string) =>
  [...document.querySelectorAll<HTMLButtonElement>("button")].find(
    (one) => words(one) === name || one.getAttribute("aria-label") === name,
  );
const exportButton = () =>
  button("Export to Excel") ?? button("Exporting…") ?? button("Building file…");
const banners = () => [
  ...document.querySelectorAll<HTMLElement>('[role="alert"], [role="status"]'),
];
const bannerWith = (text: string | RegExp) =>
  banners().find((one) =>
    typeof text === "string" ? words(one).includes(text) : text.test(words(one)),
  );
const bannerButton = (banner: HTMLElement | undefined, name: string) =>
  [...(banner?.querySelectorAll("button") ?? [])].find((one) => words(one) === name);
const building = () => bannerWith("Building your Excel file");

async function press(target: HTMLElement | undefined | null) {
  if (!target) throw new Error("nothing to press");
  act(() => target.click());
  await settle();
}

async function changeBusinesses(next: Record<string, string[]>) {
  await act(async () => {
    auth.businesses = next;
    for (const listener of auth.listeners) listener();
  });
  await settle();
}

async function setOnline(next: boolean) {
  online = next;
  act(() => {
    window.dispatchEvent(new Event(next ? "online" : "offline"));
  });
  await settle();
}

async function setVisible(next: boolean) {
  visibility = next ? "visible" : "hidden";
  await act(async () => {
    document.dispatchEvent(new Event("visibilitychange"));
  });
  await settle();
}

/**
 * B312: opens This month for A, counts 2,000 jobs, and `exportJobs` answers 422
 * `export_too_large` (the list grew between the count and the export); presses Export to Excel.
 */
async function growOne() {
  api.count = countOf(EXPORT_INSTANT_MAX_JOBS);
  api.instant = () => failed("export_too_large");
  await open();
  await press(exportButton());
}

/** Opens This month for A, counts 2,480 jobs and presses Export to Excel: one queued export. */
async function queueOne(inShell = false) {
  api.count = countOf(2480);
  await open(inShell);
  await press(exportButton());
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-12-15T18:00:00Z"));
  api.searched.length = 0;
  api.exported.length = 0;
  api.queued.length = 0;
  api.polled.length = 0;
  api.listed = 0;
  api.count = countOf(142);
  api.instant = fileAnswer;
  api.queue = queuedAnswer;
  api.getExport = exportIn("building");
  auth.businesses = { [A]: OWNER };
  auth.listeners.clear();
  online = true;
  vi.spyOn(window.navigator, "onLine", "get").mockImplementation(() => online);
  visibility = "visible";
  Object.defineProperty(document, "visibilityState", {
    configurable: true,
    get: () => visibility,
  });
  URL.createObjectURL = vi.fn(() => "blob:jovi/1");
  URL.revokeObjectURL = vi.fn();
  vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => undefined);
  client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  router = undefined;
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

describe("big export: choose instant or queued (This month)", () => {
  it("WQ1. Given This month with filters F, when the owner presses Export to Excel, then one `searchJobs` call with F and `limit` 1 reads the count first", async () => {
    await open();

    await press(exportButton());

    expect(api.searched).toHaveLength(1);
    expect(api.searched[0]).toMatchObject({ ...MONTH_FILTERS, limit: 1 });
    expect([...((api.searched[0]?.statuses as string[]) ?? [])].sort()).toEqual([
      "canceled",
      "done",
    ]);
  });

  it("WQ2. Given the count is 2,000 (`EXPORT_INSTANT_MAX_JOBS`) or less, when the export runs, then `exportJobs` is called as before and nothing is queued (B106 states unchanged)", async () => {
    api.count = countOf(EXPORT_INSTANT_MAX_JOBS);
    await open();

    await press(exportButton());

    expect(api.searched).toHaveLength(1);
    expect(api.exported).toHaveLength(1);
    expect(api.exported[0]).toMatchObject(MONTH_FILTERS);
    expect(api.queued).toEqual([]);
    expect(bannerWith("Downloaded 142 jobs, $18,420.00")).toBeDefined();
  });

  it("WQ3. Given the count is 2,480, when the export runs, then `queueJobsExport` is called once with a new uuid id and the same filters F, and `exportJobs` is not called", async () => {
    api.count = countOf(2480);
    await open();

    await press(exportButton());

    expect(api.queued).toHaveLength(1);
    const { id, ...filters } = api.queued[0] ?? {};
    expect(String(id)).toMatch(UUID);
    expect(filters).toMatchObject(MONTH_FILTERS);
    expect(filters).not.toHaveProperty("limit");
    expect(api.exported).toEqual([]);
  });

  it('WQ5. Given the count read fails, when the export runs, then the "export failed" banner shows with Try again and nothing is queued', async () => {
    api.count = () => failed("internal");
    await open();

    await press(exportButton());

    const banner = bannerWith("Export failed");
    expect(banner).toBeDefined();
    expect(bannerButton(banner, "Try again")).toBeDefined();
    expect(api.searched).toHaveLength(1);
    expect(api.queued).toEqual([]);
    expect(api.exported).toEqual([]);
  });
});

describe("big export: building state (This month)", () => {
  it('WQ6. Given a queued export (202 `building`), when the page shows, then the button reads "Building file…" and is off, and an info banner reads "Building your Excel file, 2,480 jobs" with the background note', async () => {
    await queueOne();

    const shownButton = button("Building file…");
    const banner = building();

    expect(shownButton).toBeDefined();
    expect(shownButton?.disabled).toBe(true);
    expect(banner?.getAttribute("role")).toBe("status");
    expect(words(banner ?? document.createElement("p"))).toContain(
      "Building your Excel file, 2,480 jobs",
    );
    expect(words(banner ?? document.createElement("p"))).toContain(
      "Big exports are built in the background. We'll tell you in Notifications when it's ready, usually in a few minutes. You can keep working.",
    );
  });

  it("WQ7. Given a queued export, when the tab is visible, then `getExport` is asked every `EXPORT_POLL_MS` with its id and businessId, and not while the tab is hidden", async () => {
    await queueOne();
    const id = String(api.queued[0]?.id);
    const before = api.polled.length;

    await wait(3 * POLL_MS);
    const whileVisible = api.polled.length - before;
    await setVisible(false);
    const hiddenFrom = api.polled.length;
    await wait(3 * POLL_MS);
    const whileHidden = api.polled.length - hiddenFrom;
    await setVisible(true);
    await wait(POLL_MS);

    expect(whileVisible).toBe(3);
    expect(api.polled.every((one) => one.exportId === id && one.businessId === A)).toBe(true);
    expect(api.polled.length).toBeGreaterThan(0);
    expect(whileHidden).toBe(0);
    expect(api.polled.length).toBeGreaterThan(hiddenFrom);
  });

  it("WQ8. Given `getExport` answers `ready`, when the poll reads it, then the banner goes, the button is back on, polling stops and the notifications list is read again", async () => {
    await queueOne(true);
    await press(button("Notifications"));
    const listedBefore = api.listed;
    api.getExport = exportIn("ready");

    await wait(POLL_MS);
    const pollsAtReady = api.polled.length;
    await wait(3 * POLL_MS);

    expect(building()).toBeUndefined();
    expect(button("Export to Excel")?.disabled).toBe(false);
    expect(pollsAtReady).toBeGreaterThan(0);
    expect(api.polled.length).toBe(pollsAtReady);
    expect(listedBefore).toBeGreaterThan(0);
    expect(api.listed).toBeGreaterThan(listedBefore);
  });

  it.each(["failed", "expired"] as const)(
    'WQ9. Given `getExport` answers `%s`, when the poll reads it, then an error banner "Export didn\'t finish" shows with Try again, and Try again queues the same filters with a new id',
    async (state) => {
      await queueOne();
      api.getExport = exportIn(state);
      await wait(POLL_MS);
      const banner = bannerWith("Export didn't finish");

      await press(bannerButton(banner, "Try again"));

      expect(banner?.getAttribute("role")).toBe("alert");
      expect(api.queued).toHaveLength(2);
      const [first, again] = api.queued;
      expect(String(again?.id)).toMatch(UUID);
      expect(again?.id).not.toBe(first?.id);
      const { id: _first, ...firstFilters } = first ?? {};
      const { id: _again, ...againFilters } = again ?? {};
      expect(againFilters).toEqual(firstFilters);
    },
  );

  // Spec: agent-os/specs/2026-12-24-1100-web-no-business (B566).
  it.each(["not_found", "permission_denied", "no_business"])(
    "Given a queued export's read is refused (%s), then it is not asked again, the banner says the export didn't finish and Export to Excel is back on",
    async (code) => {
      await queueOne();
      api.getExport = () => failed(code);
      await wait(POLL_MS);
      const asked = api.polled.length;

      await wait(3 * POLL_MS);
      await setVisible(false);
      await setVisible(true);
      await wait(POLL_MS);

      expect(api.polled).toHaveLength(asked);
      expect(building()).toBeUndefined();
      expect(bannerWith("Export didn't finish")).toBeDefined();
      expect(button("Export to Excel")?.disabled).toBe(false);
    },
  );

  it("WQ10. Given the queue POST fails with a network error, when the owner presses Try again, then the same id is sent again", async () => {
    api.queue = () => failed("service_unavailable");
    await queueOne();
    const banner = banners().find((one) => bannerButton(one, "Try again"));
    api.queue = queuedAnswer;

    await press(bannerButton(banner, "Try again"));

    expect(api.queued).toHaveLength(2);
    expect(String(api.queued[0]?.id)).toMatch(UUID);
    expect(api.queued[1]?.id).toBe(api.queued[0]?.id);
    expect(api.queued[1]).toEqual(api.queued[0]);
    expect(building()).toBeDefined();
  });

  it('WQ11. Given the queue answers 422 `export_too_large`, when shown, then the "too large" banner shows as for the instant export, with no Try again', async () => {
    api.queue = () => failed("export_too_large");

    await queueOne();

    const banner = bannerWith("Too many jobs to export");
    expect(banner).toBeDefined();
    expect(words(banner ?? document.createElement("p"))).toContain(
      "One file holds up to 10,000 jobs.",
    );
    expect(bannerButton(banner, "Try again")).toBeUndefined();
    expect(building()).toBeUndefined();
  });

  it("WQ12. Given the queue answers 429 `too_many_exports`, when shown, then an error banner says up to 3 files build at once and to try again when one is ready", async () => {
    api.queue = () => failed("too_many_exports");

    await queueOne();

    const banner = bannerWith(/up to 3/i);
    expect(banner?.getAttribute("role")).toBe("alert");
    expect(words(banner ?? document.createElement("p"))).toMatch(/at once/i);
    expect(words(banner ?? document.createElement("p"))).toMatch(/when one is ready/i);
    expect(building()).toBeUndefined();
  });

  it("WQ14. Given a queued export in business A, when the page changes to business B, then B shows no banner of A, and back on A the building banner shows", async () => {
    await queueOne();
    expect(building()).toBeDefined();

    await changeBusinesses({ [B]: OWNER });
    const onB = { banner: building(), buttonOff: button("Export to Excel")?.disabled };
    await changeBusinesses({ [A]: OWNER });

    expect(onB.banner).toBeUndefined();
    expect(onB.buttonOff).toBe(false);
    expect(building()).toBeDefined();
  });

  it("WQ14. Given a queued export, when the page remounts, then the building banner shows and the button is off", async () => {
    await queueOne();

    await open();

    expect(building()).toBeDefined();
    expect(button("Building file…")?.disabled).toBe(true);
  });

  it("WQ15. Given the browser is offline, when the page shows, then Export to Excel is off and polling waits until online", async () => {
    await queueOne();
    await setOnline(false);
    const offlineFrom = api.polled.length;

    await wait(3 * POLL_MS);
    const whileOffline = api.polled.length - offlineFrom;
    const offButtonOff = exportButton()?.disabled;
    await setOnline(true);
    await wait(POLL_MS);

    expect(offButtonOff).toBe(true);
    expect(whileOffline).toBe(0);
    expect(api.polled.length).toBeGreaterThan(offlineFrom);
  });

  it("WQ15. Given the browser is offline, when This month shows with nothing queued, then Export to Excel is off", async () => {
    online = false;

    await open();

    expect(button("Export to Excel")?.disabled).toBe(true);
  });
});

describe("big export: permissions (This month)", () => {
  it("WQ24. Given an owner without `export.run` in the business, when This month shows, then there is no Export to Excel button and no count or queue call (B106 rule)", async () => {
    auth.businesses = { [A]: ["analytics.view_all", "job.view_all"] };

    await open();

    expect(exportButton()).toBeUndefined();
    expect(api.searched).toEqual([]);
    expect(api.queued).toEqual([]);
  });

  it("WQ25. Given a queued export of business A, when its `getExport` is asked, then the businessId sent is A's (never the page's later business)", async () => {
    await queueOne();
    const id = String(api.queued[0]?.id);

    await changeBusinesses({ [B]: OWNER });
    await wait(3 * POLL_MS);
    await changeBusinesses({ [A]: OWNER, [B]: OWNER });
    await wait(POLL_MS);

    const asked = api.polled.filter((one) => one.exportId === id);
    expect(asked.length).toBeGreaterThan(0);
    expect(asked.every((one) => one.businessId === A)).toBe(true);
  });
});

describe("web export, a list that grew past 2,000 goes to the queue (B312, This month)", () => {
  it("XL1. Given This month with filters F, a count of 2,000 and `exportJobs` answering 422 `export_too_large`, when the owner presses Export to Excel, then `queueJobsExport` is called once with a uuid id and the same filters F, and nothing downloads", async () => {
    const download = vi.mocked(HTMLAnchorElement.prototype.click);

    await growOne();

    expect(api.searched).toHaveLength(1);
    expect(api.exported).toHaveLength(1);
    expect(api.queued).toHaveLength(1);
    const { id, ...filters } = api.queued[0] ?? {};
    expect(String(id)).toMatch(UUID);
    expect(filters).toMatchObject(MONTH_FILTERS);
    expect(filters).not.toHaveProperty("limit");
    expect(download).not.toHaveBeenCalled();
    expect(URL.createObjectURL).not.toHaveBeenCalled();
  });

  it('XL2. Given that re-routed export answers 202 `building` with 2,480 jobs, when the page shows, then the button reads "Building file…" and is off, the info banner reads "Building your Excel file, 2,480 jobs", and no "Too many jobs to export" banner shows', async () => {
    await growOne();

    const shownButton = button("Building file…");
    const banner = building();

    expect(shownButton).toBeDefined();
    expect(shownButton?.disabled).toBe(true);
    expect(banner?.getAttribute("role")).toBe("status");
    expect(words(banner ?? document.createElement("p"))).toContain(
      "Building your Excel file, 2,480 jobs",
    );
    expect(bannerWith("Too many jobs to export")).toBeUndefined();
  });

  it("XL4. Given the re-routed queue POST fails with a network error, when the owner presses Try again, then the same id is sent again", async () => {
    api.queue = () => failed("service_unavailable");
    await growOne();
    const banner = banners().find((one) => bannerButton(one, "Try again"));
    api.queue = queuedAnswer;

    await press(bannerButton(banner, "Try again"));

    expect(api.queued).toHaveLength(2);
    expect(String(api.queued[0]?.id)).toMatch(UUID);
    expect(api.queued[1]?.id).toBe(api.queued[0]?.id);
    expect(api.queued[1]).toEqual(api.queued[0]);
    expect(building()).toBeDefined();
  });

  it('XL5. Given the re-routed queue answers 422 `export_too_large`, when shown, then the banner reads "Too many jobs to export" and "One file holds up to 10,000 jobs." with no Try again', async () => {
    api.queue = () => failed("export_too_large");

    await growOne();

    expect(api.queued).toHaveLength(1);
    const banner = bannerWith("Too many jobs to export");
    expect(banner).toBeDefined();
    expect(words(banner ?? document.createElement("p"))).toContain(
      "One file holds up to 10,000 jobs.",
    );
    expect(bannerButton(banner, "Try again")).toBeUndefined();
    expect(building()).toBeUndefined();
  });

  it("XL6. Given the re-routed queue answers 429 `too_many_exports`, when shown, then the banner says up to 3 files build at once and to try again when one is ready", async () => {
    api.queue = () => failed("too_many_exports");

    await growOne();

    expect(api.queued).toHaveLength(1);
    const banner = bannerWith(/up to 3/i);
    expect(banner?.getAttribute("role")).toBe("alert");
    expect(words(banner ?? document.createElement("p"))).toMatch(/at once/i);
    expect(words(banner ?? document.createElement("p"))).toMatch(/when one is ready/i);
    expect(building()).toBeUndefined();
  });

  it('XL7. Given `exportJobs` answers another error (500), when shown, then the "Export failed" banner shows with Try again and nothing is queued (B106 unchanged)', async () => {
    api.count = countOf(EXPORT_INSTANT_MAX_JOBS);
    api.instant = () => failed("internal");
    await open();

    await press(exportButton());

    const banner = bannerWith("Export failed");
    expect(banner).toBeDefined();
    expect(bannerButton(banner, "Try again")).toBeDefined();
    expect(api.exported).toHaveLength(1);
    expect(api.queued).toEqual([]);
  });

  it("XL9. Given a re-routed export of business A, when the queue is called and its state is asked, then the businessId sent is A's (never the page's later business)", async () => {
    await growOne();
    const id = String(api.queued[0]?.id);

    await changeBusinesses({ [B]: OWNER });
    await wait(3 * POLL_MS);
    await changeBusinesses({ [A]: OWNER, [B]: OWNER });
    await wait(POLL_MS);

    expect(api.queued).toHaveLength(1);
    expect(api.queued[0]?.businessId).toBe(A);
    const asked = api.polled.filter((one) => one.exportId === id);
    expect(asked.length).toBeGreaterThan(0);
    expect(asked.every((one) => one.businessId === A)).toBe(true);
  });

  it("XL10. Given an owner without `export.run`, when This month shows, then there is no Export to Excel button and no export, count or queue call (B106 rule unchanged)", async () => {
    auth.businesses = { [A]: ["analytics.view_all", "job.view_all"] };
    api.count = countOf(EXPORT_INSTANT_MAX_JOBS);
    api.instant = () => failed("export_too_large");

    await open();

    expect(exportButton()).toBeUndefined();
    expect(api.exported).toEqual([]);
    expect(api.searched).toEqual([]);
    expect(api.queued).toEqual([]);
  });
});
