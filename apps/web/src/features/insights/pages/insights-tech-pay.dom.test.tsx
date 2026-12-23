// Spec: agent-os/specs/2026-12-18-1931-web-reports-tech-pay (Web, Permissions). The payroll card
// on This month with its hooks in happy-dom: what it asks the API and what it shows. No network:
// getApi is a fake; the signed in person is a fake; the download is caught at URL.createObjectURL
// and the link's click.
// Spec: agent-os/specs/2026-12-22-2012-web-money-insights-v4 (part 2: the v4 card).
// Assumed markup: the card's <h2> is "Monthly technician payroll"; the card holds its title,
// subtitle, Export payroll button ("Exporting…" while it runs, `disabled` when off), a strip of
// <dt> labels and <dd> values with the total, and a <table> with one <tr> per tech; while loading it holds skeleton
// rows with data-skeleton="row"; its failed line and Try again sit inside it. Banners are the
// shared Banner (role alert or status). A one-line cell has `truncate` on the element holding the
// text.
import { getTechPay, PRODUCT_NAME, type TechPay, XLSX_MIME_TYPE } from "@jovi/shared";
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
import { finishedValue } from "../../../../test/owner-insights.fake";
import { InsightsPage } from "..";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const A = "0193b6a0-7c00-7000-8000-00000000000a";
const B = "0193b6a0-7c00-7000-8000-00000000000b";
const DANI = "0193b6a0-7c00-7000-8000-0000000000a3";
const MARCO = "0193b6a0-7c00-7000-8000-0000000000a4";
const TOMAS = "0193b6a0-7c00-7000-8000-0000000000a5";
const GONE = "0193b6a0-7c00-7000-8000-0000000000a9";
const CHICAGO = "America/Chicago";
// "PK\x03\x04", the first bytes of every .xlsx file.
const FILE_BASE64 = "UEsDBA==";
const CARD = "Monthly technician payroll";

type Answer = { ok: true; value: unknown } | { ok: false; error: { code: string } };

const api = vi.hoisted(() => ({
  routes: [] as unknown[],
  techPayAsked: [] as Record<string, unknown>[],
  exported: [] as Record<string, unknown>[],
  techPay: (_query: Record<string, unknown>): unknown => undefined,
  exportTechPay: (_body: Record<string, unknown>): unknown => undefined,
}));
vi.mock("../../../api", () => ({
  getApi: () => ({
    call: async (route: { id?: string }, input: Record<string, Record<string, unknown>>) => {
      api.routes.push(route);
      const query = input.query ?? {};
      const body = input.body ?? {};
      const answers: Record<string, () => unknown> = {
        // What This month asks since B460; the two under it are what it asked before.
        getOwnerInsights: () => ({ ok: true, value: finishedValue(monthOf(query)) }),
        getMonthInsights: () => monthAnswer(monthOf(query)),
        getMonthBreakdowns: () => noBreakdowns(monthOf(query)),
        getTechPay: () => {
          api.techPayAsked.push(query);
          return api.techPay(query);
        },
        exportTechPay: () => {
          api.exported.push(body);
          return api.exportTechPay(body);
        },
      };
      const answer = answers[route.id ?? ""];
      return answer ? answer() : { ok: false, error: { code: "internal" } };
    },
  }),
}));
// The signed in person's businesses as a small store, like the real useBusinesses.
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

/** The asked month, else the business's current month. */
function monthOf(query: Record<string, unknown>) {
  return typeof query.month === "string" ? query.month : "2026-12";
}

function monthAnswer(month: string): Answer {
  const numbers = {
    revenueCents: 7928000,
    jobsDone: 130,
    jobsCanceled: 4,
    averageCents: 60985,
    cancelRateBasisPoints: 299,
    businessProfitCents: 5000000,
    earningsCents: null,
  };
  return {
    ok: true,
    value: {
      timeZone: CHICAGO,
      month,
      scope: "business",
      current: numbers,
      previous: numbers,
      myMonth: null,
    },
  };
}

function noBreakdowns(month: string): Answer {
  return {
    ok: true,
    value: {
      timeZone: CHICAGO,
      month,
      scope: "business",
      revenueByMonth: [],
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
}

/** Four techs, share most first; the last is a former tech with no name and a shared loss. */
const payOf = (month: string, parts: Partial<TechPay> = {}): TechPay => ({
  timeZone: CHICAGO,
  month,
  techs: [
    {
      techId: MARCO,
      name: "Marco",
      jobsDone: 41,
      revenueCents: 2500000,
      partsPaidBackCents: 0,
      shareCents: 600000,
    },
    {
      techId: TOMAS,
      name: "Tomas",
      jobsDone: 30,
      revenueCents: 1800000,
      partsPaidBackCents: 3000,
      shareCents: 420850,
    },
    {
      techId: DANI,
      name: "Dani",
      jobsDone: 58,
      revenueCents: 3624000,
      partsPaidBackCents: 12000,
      shareCents: 334400,
    },
    {
      techId: GONE,
      name: null,
      jobsDone: 1,
      revenueCents: 4000,
      partsPaidBackCents: 5000,
      shareCents: -350,
    },
  ],
  total: { jobsDone: 130, revenueCents: 7928000, partsPaidBackCents: 20000, shareCents: 1354900 },
  ...parts,
});

const payAnswer = (query: Record<string, unknown>): Answer => ({
  ok: true,
  value: payOf(monthOf(query)),
});

const exportAnswer = (body: Record<string, unknown>): Answer => ({
  ok: true,
  value: {
    fileBase64: FILE_BASE64,
    mimeType: XLSX_MIME_TYPE,
    month: body.month,
    techs: 4,
    total: payOf("2026-12").total,
  },
});

// Sees every analytics and may export (8.6).
const OWNER = ["analytics.view_all", "job.view_all", "export.run"];
const VIEWER = ["analytics.view_all", "job.view_all"];

const failed = (code: string) => (): Answer => ({ ok: false, error: { code } });
const never = () => new Promise(() => undefined);

let host: HTMLElement;
let root: Root;
let client: QueryClient;
let online = true;

const download = { clicks: [] as { name: string }[] };

const settle = async () => {
  for (let i = 0; i < 5; i += 1) {
    await act(async () => {
      await vi.advanceTimersByTimeAsync(5);
    });
  }
};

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

/** The business in view changes on the shown page, with no new mount. */
async function changeBusinesses(next: Record<string, string[]>) {
  await act(async () => {
    auth.businesses = next;
    for (const listener of auth.listeners) listener();
  });
  await settle();
}

const words = (one: Element) => one.textContent?.replace(/\s+/g, " ").trim() ?? "";
const shown = () => document.body.textContent?.replace(/\s+/g, " ") ?? "";
/** The biggest box with the card's title and no other title. */
const card = () => {
  let box = [...document.querySelectorAll("h2")].find((one) => words(one) === CARD)?.parentElement;
  while (box?.parentElement && box.parentElement.querySelectorAll("h1, h2").length === 1) {
    box = box.parentElement;
  }
  return box ?? null;
};
/** A total of the strip above the table. */
const total = (label: string) => {
  const term = [...(card()?.querySelectorAll("dt") ?? [])].find((one) => words(one) === label);
  return term?.nextElementSibling ? words(term.nextElementSibling) : undefined;
};
const cardText = () => (card() ? words(card() as HTMLElement) : "");
/** Each table row of the card as its cells' words. */
const rows = () =>
  [...(card()?.querySelectorAll("tr") ?? [])]
    .map((row) => [...row.querySelectorAll("td, th")].map(words))
    .filter((cells) => cells.length > 0);
const rowOf = (first: string) => rows().find((cells) => cells[0] === first);
const cardButton = (...names: string[]) =>
  [...(card()?.querySelectorAll("button") ?? [])].find((one) => names.includes(words(one)));
const payrollButton = () => cardButton("Export payroll", "Exporting…");
const chip = () => document.querySelector<HTMLElement>('button[aria-haspopup="menu"]');
const menuItem = (name: string) =>
  [...document.querySelectorAll<HTMLElement>('[role="menuitemradio"], [role="menuitem"]')].find(
    (one) => words(one) === name,
  );
const banners = () => [
  ...document.querySelectorAll<HTMLElement>('[role="alert"], [role="status"]'),
];
const bannerWith = (text: string) => banners().find((one) => words(one).includes(text));
const asksOfTechPay = () => api.routes.filter((route) => route === getTechPay).length;

async function press(target: HTMLElement | undefined | null) {
  if (!target) throw new Error("nothing to press");
  act(() => target.click());
  await settle();
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-12-15T18:00:00Z"));
  api.routes.length = 0;
  api.techPayAsked.length = 0;
  api.exported.length = 0;
  api.techPay = payAnswer;
  api.exportTechPay = exportAnswer;
  auth.businesses = { [B]: OWNER, [A]: OWNER };
  online = true;
  vi.spyOn(window.navigator, "onLine", "get").mockImplementation(() => online);
  download.clicks.length = 0;
  URL.createObjectURL = vi.fn(() => "blob:jovi/1");
  URL.revokeObjectURL = vi.fn();
  vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (
    this: HTMLAnchorElement,
  ) {
    download.clicks.push({ name: this.download });
  });
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  router = undefined;
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
});

afterEach(() => {
  // TanStack's online manager is global: back online, so an offline test pauses no later query.
  online = true;
  act(() => {
    window.dispatchEvent(new Event("online"));
  });
  act(() => root.unmount());
  host.remove();
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe("payroll card", () => {
  it('Given a tech pay answer, when the card shows, then it reads "Monthly technician payroll", the subtitle "December 2026 · Each tech\'s share from the percent split, after parts are paid back", and one row per tech: name, jobs, "$36,240.00", "$120.00", "$3,344.00"', async () => {
    await open();

    expect(cardText()).toContain("Monthly technician payroll");
    expect(cardText()).toContain(
      "December 2026 · Each tech's share from the percent split, after parts are paid back",
    );
    expect(rowOf("Dani")).toEqual(["Dani", "58", "$36,240.00", "$120.00", "$3,344.00"]);
    const techRows = rows().filter((cells) => /^\d+$/.test(cells[1] ?? "") && cells[0] !== "Total");
    expect(techRows.map((cells) => cells[0])).toEqual(["Marco", "Tomas", "Dani", "Removed person"]);
  });

  it("Given the answer's total, when the card shows, then the strip shows the total's numbers as answered, not as a last row (the web adds nothing)", async () => {
    // A total that is not the sum of the lines: the web must show it, not add its own.
    api.techPay = (query) => ({
      ok: true,
      value: payOf(monthOf(query), {
        total: { jobsDone: 7, revenueCents: 100, partsPaidBackCents: 200, shareCents: 300 },
      }),
    });

    await open();

    expect(["Jobs", "Revenue", "Parts paid back", "Tech share"].map(total)).toEqual([
      "7",
      "$1.00",
      "$2.00",
      "$3.00",
    ]);
    expect(rowOf("Total")).toBeUndefined();
    expect(rows().at(-1)?.[0]).toBe("Removed person");
  });

  it('Given a share of -350 and a tech with no name, when the row shows, then it reads "−$3.50" and "Removed person"', async () => {
    await open();

    expect(rowOf("Removed person")).toEqual(["Removed person", "1", "$40.00", "$50.00", "−$3.50"]);
  });

  it("Given the owner picks another month, when the card loads, then getTechPay gets that month and the business id", async () => {
    await open();
    await press(chip());

    await press(menuItem("October 2026"));

    expect(api.techPayAsked.at(-1)).toEqual({ businessId: A, month: "2026-10" });
    expect(cardText()).toContain("October 2026 · Each tech's share");
  });

  it("Given tech pay is loading, when the card shows, then skeleton rows show", async () => {
    api.techPay = never;

    await open();

    expect(card()?.querySelectorAll('[data-skeleton="row"]').length ?? 0).toBeGreaterThan(0);
    expect(rowOf("Dani")).toBeUndefined();
  });

  it('Given tech pay failed, when the card shows, then "Tech pay couldn\'t load" with Try again shows, and Try again asks again', async () => {
    api.techPay = failed("internal");
    await open();
    const asked = asksOfTechPay();
    const failedText = cardText();

    api.techPay = payAnswer;
    await press(cardButton("Try again"));

    expect(failedText).toContain("Tech pay couldn't load");
    expect(asked).toBeGreaterThan(0);
    expect(asksOfTechPay()).toBe(asked + 1);
    expect(rowOf("Dani")).toBeDefined();
    expect(cardText()).not.toContain("Tech pay couldn't load");
  });

  it('Given a month with no tech line, when the card shows, then "No tech pay this month" shows and Export payroll is off', async () => {
    api.techPay = (query) => ({
      ok: true,
      value: payOf(monthOf(query), {
        techs: [],
        total: { jobsDone: 0, revenueCents: 0, partsPaidBackCents: 0, shareCents: 0 },
      }),
    });

    await open();
    await press(payrollButton());

    expect(cardText()).toContain("No tech pay this month");
    expect((payrollButton() as HTMLButtonElement | undefined)?.disabled).toBe(true);
    expect(api.exported).toEqual([]);
  });

  it('Given a very long tech name or a large amount, when a row shows, then it stays on one line cut with "…"', async () => {
    const long = "Maximiliano Alessandro de la Cruz Fernandez-Villanueva the Third";
    api.techPay = () => ({
      ok: true,
      value: payOf("2026-12", {
        techs: [
          {
            techId: DANI,
            name: long,
            jobsDone: 58,
            revenueCents: 12345678900,
            partsPaidBackCents: 0,
            shareCents: 4320987600,
          },
        ],
      }),
    });

    await open();

    const cut = (text: string) => {
      const holder = [...(card()?.querySelectorAll<HTMLElement>("*") ?? [])].find(
        (one) => one.children.length === 0 && words(one) === text,
      );
      return holder?.getAttribute("class") ?? "";
    };
    for (const text of [long, "$123,456,789.00"]) {
      expect(cut(text)).toMatch(/\btruncate\b/);
    }
  });
});

describe("payroll export", () => {
  it(`Given month 2026-12, when Export payroll is pressed, then exportTechPay gets the business id and month 2026-12, the bytes download as "${PRODUCT_NAME} · Tech pay · Dec 2026.xlsx", and the banner reads "Downloaded tech pay · 4 techs · $13,549.00"`, async () => {
    await open();

    await press(payrollButton());

    expect(api.exported).toEqual([{ businessId: A, month: "2026-12" }]);
    expect(download.clicks).toEqual([{ name: `${PRODUCT_NAME} · Tech pay · Dec 2026.xlsx` }]);
    expect(bannerWith("Downloaded tech pay · 4 techs · $13,549.00")).toBeDefined();
  });

  it('Given an export is running, when the card shows, then the button reads "Exporting…" and is off', async () => {
    api.exportTechPay = never;
    await open();

    await press(payrollButton());

    const button = payrollButton() as HTMLButtonElement | undefined;
    expect(button && words(button)).toBe("Exporting…");
    expect(button?.disabled).toBe(true);
  });

  it('Given an export failed, when the card shows, then the "Export failed" banner shows with Try again, which asks again with the same month', async () => {
    api.exportTechPay = failed("internal");
    await open();
    await press(chip());
    await press(menuItem("October 2026"));
    await press(payrollButton());

    const banner = bannerWith("Export failed");
    const retry = [...(banner?.querySelectorAll("button") ?? [])].find(
      (one) => words(one) === "Try again",
    );
    await press(retry);

    expect(banner).toBeDefined();
    expect(download.clicks).toEqual([]);
    expect(api.exported).toEqual([
      { businessId: A, month: "2026-10" },
      { businessId: A, month: "2026-10" },
    ]);
  });

  it("Given the browser is offline, when the card shows, then the held table stays and Export payroll is off", async () => {
    await open();
    expect(rowOf("Dani")).toBeDefined();

    online = false;
    act(() => {
      window.dispatchEvent(new Event("offline"));
    });
    await settle();
    await press(payrollButton());

    expect(rowOf("Dani")).toEqual(["Dani", "58", "$36,240.00", "$120.00", "$3,344.00"]);
    expect((payrollButton() as HTMLButtonElement | undefined)?.disabled).toBe(true);
    expect(api.exported).toEqual([]);
  });
});

describe("payroll permissions", () => {
  it("Given a person with analytics.view_all but not export.run, when the card shows, then Export payroll does not show", async () => {
    auth.businesses = { [A]: VIEWER };

    await open();

    expect(rowOf("Dani")).toBeDefined();
    expect(payrollButton()).toBeUndefined();
  });

  it("Given A's tech pay is shown, when the business in view changes to B, then A's lines and A's export banner are gone", async () => {
    await open();
    await press(payrollButton());
    expect(rowOf("Dani")).toBeDefined();
    expect(bannerWith("Downloaded tech pay")).toBeDefined();
    api.techPay = never;

    await changeBusinesses({ [B]: OWNER });

    expect(api.techPayAsked.at(-1)).toMatchObject({ businessId: B });
    expect(rowOf("Dani")).toBeUndefined();
    expect(shown()).not.toContain("Marco");
    expect(bannerWith("Downloaded tech pay")).toBeUndefined();
  });
});
