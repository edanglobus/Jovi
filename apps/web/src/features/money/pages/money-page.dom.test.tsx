// Spec: agent-os/specs/2026-12-15-0715-web-money (Tech drawer, Settle up, History, States, Permissions).
// The whole page with its hooks in happy-dom: what it asks the API and what it shows. No network:
// getApi is a fake; the signed in person is a fake.
// Spec: agent-os/specs/2026-12-22-2012-web-money-insights-v4 (part 1: the v4 page).
// Assumed markup: the title is the page's <h1> ("Money"); the strip is a list of <dt> labels, each
// followed by its value and optional line; "Settle up" and "Past settle-ups" are each the
// DataTable with one band of that name (under 900 px, a <section> of that name with an <li> per
// card); a row's first button is its open button; a tech's Settle up is a button named
// "Settle up with <name>"; Look back is a card headed "Look back"; drawers are role="dialog";
// "Settle up", "Cancel", the confirm button ("Dani paid me ..." or "I paid ..."), "Show more"
// and "Try again" are buttons; loading shows [data-skeleton]; banners are the shared Banner.
import {
  closeSettlement,
  getSettlement,
  listBalances,
  listLedgerEntries,
  listSettlements,
} from "@jovi/shared";
import { onlineManager, QueryClient, QueryClientProvider } from "@tanstack/react-query";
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
import { stubWindowWidth } from "../../../../test/match-media.fake";
import { MoneyPage } from "..";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const A = "0193b6a0-7c00-7000-8000-00000000000a";
const B = "0193b6a0-7c00-7000-8000-00000000000b";
const DANI = "0193b6a0-7c00-7000-8000-0000000000a1";
const MIKE = "0193b6a0-7c00-7000-8000-0000000000a2";
const CARLOS = "0193b6a0-7c00-7000-8000-0000000000a3";
const SARA = "0193b6a0-7c00-7000-8000-0000000000a4";
const S1 = "0193b6a0-7c00-7000-8000-0000000000f1";
const S2 = "0193b6a0-7c00-7000-8000-0000000000f2";

type Answer =
  | { ok: true; value: unknown }
  | { ok: false; status?: number; error: { code: string } };
type Call = {
  routeId: string;
  input: {
    query?: Record<string, unknown>;
    params?: unknown;
    body?: unknown;
    idempotencyKey?: unknown;
  };
};

const api = vi.hoisted(() => ({
  calls: [] as Call[],
  balances: (): unknown => undefined,
  lines: (_query: Record<string, unknown>): unknown => undefined,
  settlements: (_query: Record<string, unknown>): unknown => undefined,
  settlement: (): unknown => undefined,
  close: (): unknown => undefined,
  answers: {} as Record<string, (query: Record<string, unknown>, input: unknown) => unknown>,
}));
vi.mock("../../../api", () => ({
  getApi: () => ({
    call: async (route: { id?: string }, input: Record<string, Record<string, unknown>>) => {
      api.calls.push({ routeId: route.id ?? "", input } as Call);
      const answer = api.answers[route.id ?? ""];
      if (answer) return answer(input.query ?? {}, input);
      return { ok: false, error: { code: "internal" } };
    },
  }),
}));
const auth = vi.hoisted(() => ({ businesses: {} as Record<string, string[]> }));
vi.mock("../../auth", () => ({ useBusinesses: () => auth.businesses, useUserId: () => null }));

const OWNER = ["balance.view_own", "balance.view_all", "settlement.manage"];
const VIEWER = ["balance.view_own", "balance.view_all"];
const ANALYST = [...OWNER, "analytics.view_all"];

const ok = (value: unknown): Answer => ({ ok: true, value });
const failed = (code: string, status = 500): Answer => ({ ok: false, status, error: { code } });
const never = () => new Promise(() => undefined);

const balance = (techId: string, techName: string | null, balanceCents: number) => ({
  techId,
  techName,
  balanceCents,
  jobs: balanceCents === 0 ? 0 : 1,
  settledAt: null,
});
const WEEK = [
  balance(DANI, "Dani", -41650),
  balance(MIKE, "Mike", -18000),
  balance(CARLOS, "Carlos", 6300),
  balance(SARA, "Sara", 0),
];
const entry = (n: number, cents: number, kind = "job", jobTypeName: string | null = "Repair") => ({
  id: `0193b6a0-7c00-7000-8000-0000000001${n.toString().padStart(2, "0")}`,
  techId: DANI,
  jobId: null,
  kind,
  cents,
  createdBy: null,
  createdAt: "2026-12-05T18:00:00.000Z",
  jobTypeName,
});
const settlementOf = (id: string, techId: string, amountCents: number, entryCount: number) => ({
  id,
  businessId: A,
  techId,
  amountCents,
  entryCount,
  closedAt: "2026-12-05T18:00:00.000Z",
  closedBy: null,
});

const question = () => ({
  id: "0193b6a0-7c00-7000-8000-000000000401",
  businessId: A,
  jobId: "0193b6a0-7c00-7000-8000-0000000003a1",
  jobNumber: 1842,
  jobTypeName: "Lockout",
  techId: DANI,
  techName: "Naomi",
  reason: "wrong_price",
  note: null,
  createdAt: "2026-12-09T18:00:00.000Z",
  answeredAt: null,
});

let host: HTMLElement;
let root: Root;
let client: QueryClient;
let online = true;
let keyCount = 0;

const settle = async () => {
  for (let i = 0; i < 5; i += 1) {
    await act(async () => {
      await vi.advanceTimersByTimeAsync(5);
    });
  }
};
const render = () =>
  act(() =>
    root.render(
      <QueryClientProvider client={client}>
        <MoneyPage />
      </QueryClientProvider>,
    ),
  );
async function open() {
  render();
  await settle();
}

/** The page on a small test router, as money-url.dom.test.tsx does. */
async function openUrl(url: string) {
  const top = createRootRoute({ component: () => <Outlet /> });
  const money = createRoute({ getParentRoute: () => top, path: "/money", component: MoneyPage });
  const router = createRouter({
    routeTree: top.addChildren([money]),
    history: createMemoryHistory({ initialEntries: [url] }),
  });
  await act(async () => {
    root.render(
      <QueryClientProvider client={client}>
        <RouterProvider router={router} />
      </QueryClientProvider>,
    );
  });
  await settle();
  return router;
}

const words = (one: Element) => one.textContent?.replace(/\s+/g, " ").trim() ?? "";
const shown = () => document.body.textContent?.replace(/\s+/g, " ") ?? "";
const buttons = (within: ParentNode = document) => [...within.querySelectorAll("button")];
const button = (name: string, within: ParentNode = document) =>
  buttons(within).find((one) => words(one) === name || one.getAttribute("aria-label") === name);
const dialog = () => document.querySelector<HTMLElement>('[role="dialog"]');
const inDialog = (name: string) => button(name, dialog() ?? document.createElement("div"));
/** The texts an element shows, one per piece, without what is hidden from screen readers. */
function texts(one: Element | null | undefined): string[] {
  if (!one || one.getAttribute("aria-hidden") === "true") return [];
  return [...one.childNodes].flatMap((node) => {
    if (node.nodeType === Node.ELEMENT_NODE) return texts(node as Element);
    const text = node.textContent?.replace(/\s+/g, " ").trim() ?? "";
    return text ? [text] : [];
  });
}
const read = (one: Element | null | undefined) => texts(one).join(" ");

/** A strip number: its value and, when there is one, the line under it. */
const stat = (label: string) => {
  const term = [...document.querySelectorAll("dt")].find((one) => words(one) === label);
  return term ? [...(term.parentElement?.children ?? [])].slice(1).map(words) : undefined;
};
const strip = () =>
  [...document.querySelectorAll("dt")].find((one) => words(one) === "Techs owe you");
const tableOf = (band: string) =>
  [...document.querySelectorAll("table")].find((one) => {
    const head = one.querySelector('th[scope="rowgroup"]');
    return head !== null && words(head) === band;
  });
const rowsOf = (band: string) =>
  [...(tableOf(band)?.querySelectorAll("tbody tr") ?? [])].filter((one) => one.querySelector("td"));
const tableRow = (name: string) =>
  rowsOf("Settle up").find((one) => read(one.querySelector("td")) === name);
const cells = (name: string) => [...(tableRow(name)?.querySelectorAll("td") ?? [])].map(read);
const rowNames = () => rowsOf("Settle up").map((one) => read(one.querySelector("td")));
const settlementRows = () => rowsOf("Past settle-ups");
const settlementRow = (name: string) =>
  settlementRows().find((one) => read(one.querySelector("td")) === name);
const openButton = (row: Element | undefined) => row?.querySelector("button") ?? undefined;
const settleButton = (name: string) =>
  document.querySelector<HTMLButtonElement>(`button[aria-label="Settle up with ${name}"]`);
const settleButtons = () => buttons().filter((one) => words(one) === "Settle up");
/** The <section> a heading names. */
const sectionTitled = (title: string) =>
  [...document.querySelectorAll("h2")].find((one) => words(one) === title)?.closest("section") ??
  undefined;
const link = (href: string) =>
  document.querySelector<HTMLAnchorElement>(`a[href="${href}"]`) ?? undefined;
/** A card under 900 px, by the tech's name. */
const cardsOf = (band: string) => [
  ...(document.querySelector(`section[aria-label="${band}"]`)?.querySelectorAll("li") ?? []),
];
const cardOf = (band: string, name: string) =>
  cardsOf(band).find((one) => texts(one).includes(name));
const banner = (text: string) =>
  [...document.querySelectorAll<HTMLElement>('[role="alert"], [role="status"]')].find((one) =>
    words(one).includes(text),
  );
const isAbove = (first: Element | undefined, second: Element | undefined) =>
  Boolean(
    first && second && first.compareDocumentPosition(second) & Node.DOCUMENT_POSITION_FOLLOWING,
  );
const callsTo = (route: { id: string }) => api.calls.filter((one) => one.routeId === route.id);

async function press(target: Element | undefined | null) {
  if (!target) throw new Error("nothing to press");
  act(() => (target as HTMLElement).click());
  await settle();
}
const openTech = async (name: string) =>
  press(tableRow(name)?.querySelector("button") ?? tableRow(name));
const openConfirm = async (name: string) => {
  await openTech(name);
  await press(inDialog("Settle up"));
};
const confirmButton = () =>
  buttons(dialog() ?? document.createElement("div")).find((one) =>
    / paid me \$|^I paid /.test(words(one)),
  );

async function goOffline() {
  online = false;
  onlineManager.setOnline(false);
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
  api.answers = {
    getCalendar: (query) => ({
      ok: true,
      value: { timeZone: "America/Chicago", from: query.from, days: 1, techs: [] },
    }),
    listBalances: () => api.balances(),
    listLedgerEntries: (query) => api.lines(query),
    listSettlements: (query) => api.settlements(query),
    getSettlement: () => api.settlement(),
    closeSettlement: () => api.close(),
    // B196: the page also asks the open fix requests; none here.
    listFixRequests: () => ok({ items: [], nextCursor: null }),
  };
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-12-15T18:00:00Z"));
  api.calls.length = 0;
  api.balances = () => ok({ balances: WEEK });
  api.lines = () =>
    ok({ items: [entry(1, -30000), entry(2, -11650, "correction", null)], nextCursor: null });
  api.settlements = (query) =>
    ok({
      items:
        query.techId === DANI
          ? [settlementOf(S1, DANI, -41650, 14)]
          : query.techId === CARLOS
            ? [settlementOf(S2, CARLOS, 6300, 2)]
            : [],
      nextCursor: null,
    });
  api.settlement = () =>
    ok({ settlement: settlementOf(S1, DANI, -41650, 14), entries: [entry(1, -30000)] });
  api.close = () => ok({ settlement: settlementOf(S1, DANI, -41650, 14) });
  auth.businesses = { [B]: OWNER, [A]: OWNER };
  online = true;
  onlineManager.setOnline(true);
  keyCount = 0;
  vi.spyOn(window.navigator, "onLine", "get").mockImplementation(() => online);
  vi.spyOn(globalThis.crypto, "randomUUID").mockImplementation(() => {
    keyCount += 1;
    return `0193b6a0-7c00-7000-8000-${keyCount.toString().padStart(12, "0")}`;
  });
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
  onlineManager.setOnline(true);
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe("money page who owes you", () => {
  it("Given balances, then the total and one row per tech with Settle up come before This month and History", async () => {
    auth.businesses = { [A]: ANALYST };

    await open();

    expect(rowNames()).toEqual(["Dani", "Mike", "Carlos", "Sara"]);
    expect(settleButton("Dani")).not.toBeNull();
    expect(isAbove(strip(), tableOf("Settle up"))).toBe(true);
    expect(isAbove(tableOf("Settle up"), link("/insights"))).toBe(true);
    expect(isAbove(tableOf("Settle up"), link("/insights/history?from=money"))).toBe(true);
  });

  it('Given Dani -41650, Mike -18000 and Carlos 6300, then the strip reads Techs owe you "$596.50" "From Dani and Mike" and You owe "$63.00" "To Carlos"', async () => {
    await open();

    expect(stat("Techs owe you")).toEqual(["$596.50", "From Dani and Mike"]);
    expect(stat("You owe")).toEqual(["$63.00", "To Carlos"]);
  });

  it('Given three techs who owe, then the line reads "From 3 techs"; given no tech on a side, then "$0.00" with no line', async () => {
    api.balances = () =>
      ok({
        balances: [
          balance(DANI, "Dani", -100),
          balance(MIKE, "Mike", -200),
          balance(SARA, "Sara", -300),
        ],
      });

    await open();

    expect(stat("Techs owe you")).toEqual(["$6.00", "From 3 techs"]);
    expect(stat("You owe")).toEqual(["$0.00"]);
  });

  it("Given open questions, then the questions line still shows under the header, above the strip", async () => {
    api.answers.listFixRequests = () => ok({ items: [question()], nextCursor: null });

    await open();

    const line = button("1 question from a tech");
    expect(isAbove(document.querySelector("h1") ?? undefined, line)).toBe(true);
    expect(isAbove(line, strip())).toBe(true);
  });
});

describe("money page settle up", () => {
  it('Given balances, then the table has the band "Settle up" and a row per tech, largest first and $0 techs last, with avatar and name, status, last settled and balance', async () => {
    api.balances = () => ok({ balances: [...WEEK].reverse() });

    await open();

    expect(rowNames()).toEqual(["Dani", "Mike", "Carlos", "Sara"]);
    expect(tableRow("Dani")?.querySelector('td [role="img"]')?.getAttribute("aria-label")).toBe(
      "Dani",
    );
    expect(cells("Dani").slice(0, 4)).toEqual(["Dani", "Owes you", "Dec 5, 2026", "+$416.50"]);
  });

  it('Given Dani, Carlos and Sara, then their rows read "Owes you" "+$416.50", "You owe" "−$63.00" and "Settled" "$0.00"', async () => {
    await open();

    expect(rowNames()).toEqual(["Dani", "Mike", "Carlos", "Sara"]);
    expect([cells("Dani")[1], cells("Dani")[3]]).toEqual(["Owes you", "+$416.50"]);
    expect([cells("Carlos")[1], cells("Carlos")[3]]).toEqual(["You owe", "−$63.00"]);
    expect([cells("Sara")[1], cells("Sara")[3]]).toEqual(["Settled", "$0.00"]);
  });

  it('Given a tech whose newest settlement closed 2026-12-05 in America/Chicago, when the row shows, then Last settled reads "Dec 5, 2026"; with none it reads "—"', async () => {
    await open();

    expect(cells("Dani")[2]).toBe("Dec 5, 2026");
    expect(cells("Mike")[2]).toBe("—");
  });

  it("Given a zero balance, then it has no Settle up button", async () => {
    await open();

    expect(settleButton("Dani")).not.toBeNull();
    expect(tableRow("Sara")).toBeDefined();
    expect(settleButton("Sara")).toBeNull();
    expect(cells("Sara")).not.toContain("Settle up");
  });

  it('Given a balance not 0 and `settlement.manage`, then the row has Settle up, named "Settle up with Dani"', async () => {
    await open();

    const inRow = button("Settle up with Dani", tableRow("Dani") ?? document.createElement("tr"));
    expect(inRow && words(inRow)).toBe("Settle up");
    expect(settleButtons()).toHaveLength(3);
  });

  it('Given Dani\'s Settle up is pressed, then his drawer opens on "Dani owes you $416.50" and nothing is sent; given Carlos\'s, then on "You owe Carlos $63.00"', async () => {
    await open();

    await press(settleButton("Dani"));
    const dani = words(dialog() ?? document.createElement("div"));
    await press(inDialog("Close"));
    await press(settleButton("Carlos"));
    const carlos = words(dialog() ?? document.createElement("div"));

    expect(dani).toContain("Dani owes you $416.50");
    expect(carlos).toContain("You owe Carlos $63.00");
    expect(callsTo(closeSettlement)).toEqual([]);
  });

  it("Given Dani paid me $416.50 is pressed, then `closeSettlement` is sent once with that business and tech, and the row then shows the API's new balance with no button", async () => {
    await open();
    await press(settleButton("Dani"));
    api.balances = () => ok({ balances: [balance(DANI, "Dani", 0), ...WEEK.slice(1)] });

    await press(inDialog("Dani paid me $416.50"));

    expect(callsTo(closeSettlement).map((one) => one.input.body)).toEqual([
      { businessId: A, techId: DANI, seenBalanceCents: -41650 },
    ]);
    expect(cells("Dani")[3]).toBe("$0.00");
    expect(settleButton("Dani")).toBeNull();
    expect(words(dialog() as HTMLElement)).toContain("You and Dani are square");
  });

  // Spec: agent-os/specs/2026-12-27-1346-settle-like-people (B865)
  it.each([
    ["Dani owes again", () => ok({ balances: [balance(DANI, "Dani", -5000), ...WEEK.slice(1)] })],
    ["the balances are refused", () => failed("permission_denied")],
  ])('Given "square" shows, when %s, then it goes and does not come back', async (_, answer) => {
    const even = () => ok({ balances: [balance(DANI, "Dani", 0), ...WEEK.slice(1)] });
    await open();
    await press(settleButton("Dani"));
    api.balances = even;
    await press(inDialog("Dani paid me $416.50"));
    const before = words(document.body);

    api.balances = answer;
    await reload();
    const after = words(document.body);
    api.balances = even;
    await reload();

    expect(before).toContain("are square");
    expect(after).not.toContain("are square");
    expect(words(document.body)).not.toContain("are square");
  });

  it('Given offline, or a failed reload with "Couldn\'t refresh", when Settle up is pressed, then nothing opens and nothing is sent', async () => {
    await open();
    await goOffline();
    await press(settleButton("Dani"));
    const offline = [settleButton("Dani")?.getAttribute("aria-disabled"), dialog()];
    online = true;
    onlineManager.setOnline(true);
    act(() => {
      window.dispatchEvent(new Event("online"));
    });
    api.balances = () => failed("internal");
    await reload();

    await press(settleButton("Dani"));

    expect(offline).toEqual(["true", null]);
    expect(banner("Couldn't refresh")).toBeDefined();
    expect(settleButton("Dani")?.getAttribute("aria-disabled")).toBe("true");
    expect(dialog()).toBeNull();
    expect(callsTo(closeSettlement)).toEqual([]);
  });

  it("Given a click on a row, or Enter on its open button, then the tech drawer opens with the open lines and the row is marked", async () => {
    await open();
    await press(tableRow("Dani")?.querySelector("td"));
    const clicked = words(dialog() ?? document.createElement("div"));
    const clickedMark = openButton(tableRow("Dani"))?.getAttribute("aria-current");
    await press(inDialog("Close"));
    // Enter on a real <button> is a click; happy-dom does not turn the key into one.
    const byKey = openButton(tableRow("Mike"));
    byKey?.focus();
    const focused = document.activeElement === byKey;

    await press(byKey);

    expect(clicked).toContain("Dani owes you");
    expect(clicked).toContain("Repair");
    expect(clickedMark).toBe("true");
    expect([byKey?.tagName, byKey?.type, focused]).toEqual(["BUTTON", "button", true]);
    expect(words(dialog() ?? document.createElement("div"))).toContain("Mike owes you");
    expect(openButton(tableRow("Mike"))?.getAttribute("aria-current")).toBe("true");
  });

  it("Given the drawer opened from a row, when it closes, then the focus is back on that row's open button", async () => {
    await open();
    await press(tableRow("Mike")?.querySelector("td"));
    const opened = dialog() !== null;

    await press(inDialog("Close"));

    expect(opened).toBe(true);
    expect(dialog()).toBeNull();
    expect(document.activeElement).toBe(openButton(tableRow("Mike")));
  });

  it('Given a tech with an open question, then the name reads "Naomi (disputed)"', async () => {
    api.balances = () => ok({ balances: [balance(DANI, "Naomi", -12000)] });
    api.answers.listFixRequests = () => ok({ items: [question()], nextCursor: null });

    await open();

    expect(rowNames()).toEqual(["Naomi (disputed)"]);
  });

  it("Given the page, then the header has no Settle up menu, and no text counts jobs since the last settle-up", async () => {
    await open();

    expect(settleButton("Dani")).not.toBeNull();
    expect(document.querySelector('[aria-haspopup="menu"]')).toBeNull();
    expect(document.querySelector('[role="menu"]')).toBeNull();
    expect(shown()).not.toMatch(/\d+ jobs? since|since (the )?last settle/i);
  });
});

describe("money page look back", () => {
  it("Given `analytics.view_all`, then Look back shows after Settle up with This month, a link to `/insights`, and History, a link to `/insights/history?from=money`", async () => {
    auth.businesses = { [A]: ANALYST };

    await open();

    const lookBack = sectionTitled("Look back");
    expect(isAbove(tableOf("Settle up"), lookBack)).toBe(true);
    for (const [href, label] of [
      ["/insights", "This month"],
      ["/insights/history?from=money", "History"],
    ] as const) {
      const one = link(href);
      expect(lookBack?.contains(one ?? null), href).toBe(true);
      expect(words(one?.closest("li") ?? one ?? document.createElement("a")), href).toContain(
        label,
      );
    }
  });

  it("Given no `analytics.view_all`, or Insights shows another business than Money, then Look back does not show", async () => {
    auth.businesses = { [A]: ANALYST };
    await open();
    // First that it can show, so "does not show" is not true by accident.
    const shows = sectionTitled("Look back") !== undefined;
    const seen: unknown[] = [];

    const cases: Record<string, string[]>[] = [{ [A]: OWNER }, { [A]: OWNER, [B]: ANALYST }];
    for (const businesses of cases) {
      act(() => root.render(null));
      client.clear();
      auth.businesses = businesses;
      await open();
      seen.push([
        rowNames().length,
        sectionTitled("Look back"),
        document.querySelector('a[href^="/insights"]'),
      ]);
    }

    expect(shows).toBe(true);
    expect(seen).toEqual([
      [4, undefined, null],
      [4, undefined, null],
    ]);
  });
});

/** Dani's Confirm is sent and his drawer closed before the API answers; returns the answer's door. */
async function leaveDaniSending() {
  let answer: (value: Answer) => void = () => undefined;
  api.close = () =>
    new Promise((resolve) => {
      answer = resolve;
    });
  await press(settleButton("Dani"));
  await press(confirmButton());
  await press(inDialog("Close"));
  return async (value: Answer) => {
    await act(async () => answer(value));
    await settle();
  };
}

describe("money page settle up answers late", () => {
  const settled = ok({ settlement: settlementOf(S1, DANI, -41650, 14) });

  it.each([
    ["settled", settled],
    ["already settled", failed("nothing_to_settle", 409)],
    ["failed", failed("internal")],
  ])(
    "Given Dani's Confirm still sends and Mike's step is open, when Dani's answer is %s, then Mike's step stays as it was",
    async (_case, value) => {
      await open();
      const answerDani = await leaveDaniSending();
      await press(settleButton("Mike"));

      await answerDani(value);

      const mike = words(dialog() ?? document.createElement("div"));
      expect(mike).toContain("Mike owes you $180.00");
      expect(mike).not.toContain("The settle-up didn't go through");
      expect((confirmButton() as HTMLButtonElement | undefined)?.disabled).toBe(false);
      await press(confirmButton());
      expect(callsTo(closeSettlement).map((one) => one.input.body)).toEqual([
        { businessId: A, techId: DANI, seenBalanceCents: -41650 },
        { businessId: A, techId: MIKE, seenBalanceCents: -18000 },
      ]);
    },
  );

  it("Given Dani's step was closed while it sent, when it fails, then a banner on the page says so, names Dani, and its Settle up opens his step again", async () => {
    await open();
    const answerDani = await leaveDaniSending();
    const before = banner("The settle-up didn't go through");

    await answerDani(failed("internal"));

    const said = banner("The settle-up didn't go through");
    expect(before).toBeUndefined();
    expect(dialog()).toBeNull();
    expect(words(said ?? document.createElement("div"))).toContain("Dani owes you");
    await press(button("Settle up", said ?? document.createElement("div")));
    expect(words(dialog() ?? document.createElement("div"))).toContain("Dani owes you $416.50");
    expect(banner("The settle-up didn't go through")).toBeUndefined();
  });

  // Spec: agent-os/specs/2026-12-25-1831-time-limit-and-offline (B604)
  it("Given Dani's step was closed while it sent, when no answer comes, then the banner says we can't tell and the balances are read again; at $0.00 it goes", async () => {
    await open();
    const answerDani = await leaveDaniSending();
    const before = callsTo(listBalances).length;

    await answerDani(failed("service_unavailable"));

    const unsure = "We can't tell if the settle-up went through";
    expect(words(banner(unsure) ?? document.createElement("div"))).toContain("Dani owes you");
    expect(banner("The settle-up didn't go through")).toBeUndefined();
    expect(callsTo(listBalances).length).toBeGreaterThan(before);
    api.balances = () => ok({ balances: [balance(DANI, "Dani", 0), ...WEEK.slice(1)] });
    await reload();
    expect(banner(unsure)).toBeUndefined();
  });

  it("Given the banner for Dani, when his balance reads $0.00 and later he owes again, then the banner doesn't come back", async () => {
    await open();
    const answerDani = await leaveDaniSending();
    await answerDani(failed("internal"));
    const before = banner("The settle-up didn't go through");

    api.balances = () => ok({ balances: [balance(DANI, "Dani", 0), ...WEEK.slice(1)] });
    await reload();
    const atZero = banner("The settle-up didn't go through");
    api.balances = () => ok({ balances: [balance(DANI, "Dani", -5000), ...WEEK.slice(1)] });
    await reload();

    expect(before).toBeDefined();
    expect(atZero).toBeUndefined();
    expect(settleButton("Dani")).not.toBeNull();
    expect(banner("The settle-up didn't go through")).toBeUndefined();
  });

  it("Given Dani's step was opened again while the first still sends, when that one settles, then no step for $0.00 is left", async () => {
    await open();
    const answerDani = await leaveDaniSending();
    await press(settleButton("Dani"));
    api.balances = () => ok({ balances: [balance(DANI, "Dani", 0), ...WEEK.slice(1)] });

    await answerDani(settled);

    expect(words(dialog() ?? document.createElement("div"))).toContain("All settled with Dani");
    expect(confirmButton()).toBeUndefined();
  });

  it.each([
    ["settled", settled],
    ["failed", failed("internal")],
  ])(
    "Given the business changed while Dani's Confirm sent, when it is %s, then nothing of it shows and the new business's step stays",
    async (_case, value) => {
      await open();
      const answerDani = await leaveDaniSending();
      auth.businesses = { [B]: OWNER };
      await open();
      await press(settleButton("Dani"));

      await answerDani(value);

      expect(words(dialog() ?? document.createElement("div"))).toContain("Dani owes you $416.50");
      expect(shown()).not.toContain("The settle-up didn't go through");
    },
  );
});

describe("money page tech drawer", () => {
  it('Given the owner opens Dani\'s row, when the drawer opens, then it asks `listLedgerEntries` with that business, Dani\'s id and 20 a page, and shows "Dani owes you" and "$416.50"', async () => {
    await open();

    await openTech("Dani");

    expect(callsTo(listLedgerEntries)[0]?.input.query).toEqual({
      businessId: A,
      techId: DANI,
      limit: 20,
    });
    expect(words(dialog() as HTMLElement)).toContain("Dani owes you");
    expect(words(dialog() as HTMLElement)).toContain("$416.50");
  });

  it("Given Dani's open lines, when the drawer shows them, then each line has the phone's title, date and signed amount (job type, \"Amount corrected\")", async () => {
    await open();

    await openTech("Dani");

    const text = words(dialog() as HTMLElement);
    expect(text).toContain("Repair");
    expect(text).toContain("Dec 5, 2026");
    expect(text).toContain("$300.00");
    expect(text).toContain("Amount corrected");
    expect(text).toContain("$116.50");
  });

  it("Given a next page, when Show more is pressed, then the next cursor is asked and the lines are added below", async () => {
    api.lines = (query) =>
      query.cursor === "c2"
        ? ok({ items: [entry(3, -500, "job", "Lockout")], nextCursor: null })
        : ok({ items: [entry(1, -30000)], nextCursor: "c2" });
    await open();
    await openTech("Dani");

    await press(inDialog("Show more"));

    expect(callsTo(listLedgerEntries).at(-1)?.input.query).toMatchObject({ cursor: "c2" });
    const text = words(dialog() as HTMLElement);
    expect(text).toContain("Repair");
    expect(text).toContain("Lockout");
    expect(text.indexOf("Repair")).toBeLessThan(text.indexOf("Lockout"));
  });

  it('Given Sara at $0 with no open lines, when her drawer opens, then it reads "All settled with Sara" and has no Settle up', async () => {
    api.lines = () => ok({ items: [], nextCursor: null });
    await open();

    await openTech("Sara");

    expect(words(dialog() as HTMLElement)).toContain("All settled with Sara");
    expect(inDialog("Settle up")).toBeUndefined();
  });
});

describe("money page close week", () => {
  it('Given Dani owes $416.50, when Settle up is pressed, then the drawer reads "Dani owes you $416.50" and the body', async () => {
    await open();

    await openConfirm("Dani");

    const text = words(dialog() as HTMLElement);
    expect(text).toContain("Dani owes you $416.50");
    expect(text).toContain(
      "Confirm when the money is in your hand. This closes Dani's week and starts a new balance at $0.",
    );
  });

  it('Given the business owes Carlos $63.00, when Settle up is pressed, then it reads "You owe Carlos $63.00" and the body', async () => {
    await open();

    await openConfirm("Carlos");

    const text = words(dialog() as HTMLElement);
    expect(text).toContain("You owe Carlos $63.00");
    expect(text).toContain(
      "Confirm when Carlos has the money. This closes Carlos's week and starts a new balance at $0.",
    );
  });

  it("Given the confirm step, when Cancel is pressed, then nothing is sent", async () => {
    await open();
    await openConfirm("Dani");

    await press(inDialog("Cancel"));

    expect(callsTo(closeSettlement)).toEqual([]);
  });

  it("Given the confirm step, when the owner confirms, then `closeSettlement` is sent with that business and tech and an Idempotency-Key, and balances, that tech's lines and the history are read again", async () => {
    await open();
    await openConfirm("Dani");
    const before = {
      balances: callsTo(listBalances).length,
      lines: callsTo(listLedgerEntries).length,
      history: callsTo(listSettlements).length,
    };

    await press(confirmButton());

    const sent = callsTo(closeSettlement);
    expect(sent).toHaveLength(1);
    expect(sent[0]?.input.body).toEqual({ businessId: A, techId: DANI, seenBalanceCents: -41650 });
    expect(String(sent[0]?.input.idempotencyKey ?? "")).not.toBe("");
    expect(callsTo(listBalances).length).toBeGreaterThan(before.balances);
    expect(callsTo(listLedgerEntries).length).toBeGreaterThan(before.lines);
    expect(callsTo(listSettlements).length).toBeGreaterThan(before.history);
  });

  it("Given a confirm that failed, when Try again is pressed, then the same Idempotency-Key is sent, so one settlement at most", async () => {
    api.close = () => failed("internal");
    await open();
    await openConfirm("Dani");
    await press(confirmButton());

    await press(inDialog("Try again"));

    const sent = callsTo(closeSettlement);
    expect(sent).toHaveLength(2);
    expect(sent[1]?.input.idempotencyKey).toBe(sent[0]?.input.idempotencyKey);
  });

  it('Given 409 `nothing_to_settle`, when the owner confirms, then it reads "Already settled" and balances are read again', async () => {
    api.close = () => failed("nothing_to_settle", 409);
    await open();
    await openConfirm("Dani");
    const before = callsTo(listBalances).length;

    await press(confirmButton());

    expect(shown()).toContain("Already settled");
    expect(callsTo(listBalances).length).toBeGreaterThan(before);
  });

  it('Given another failure, when it arrives, then it reads "Couldn\'t complete settlement" with Try again', async () => {
    api.close = () => failed("internal");
    await open();
    await openConfirm("Dani");

    await press(confirmButton());

    expect(shown()).toContain("The settle-up didn't go through");
    expect(inDialog("Try again")).toBeDefined();
  });

  it("Given the browser is offline, when the confirm step shows, then Confirm is off", async () => {
    await open();
    await openConfirm("Dani");

    await goOffline();

    expect((confirmButton() as HTMLButtonElement | undefined)?.disabled).toBe(true);
    await press(confirmButton());
    expect(callsTo(closeSettlement)).toEqual([]);
  });

  it('Given a reload failed and "Couldn\'t refresh" shows, when the confirm step shows, then Confirm and Settle up are off (Settle up settles the live balance, not the held one)', async () => {
    await open();
    await openConfirm("Dani");
    api.balances = () => failed("internal");

    await reload();

    expect(banner("Couldn't refresh")).toBeDefined();
    expect((confirmButton() as HTMLButtonElement | undefined)?.disabled).toBe(true);
    await press(confirmButton());
    expect(callsTo(closeSettlement)).toEqual([]);
    expect(settleButton("Dani")?.getAttribute("aria-disabled")).toBe("true");
  });
});

// Spec: agent-os/specs/2026-12-23-0001-settle-up-seen-amount (B441)
describe("money page settles the amount seen", () => {
  const CHANGED = "The balance changed, so this didn't go through. Check the amount and try again.";
  const dialogWords = () => words(dialog() ?? document.createElement("div"));
  const sentAmounts = () =>
    callsTo(closeSettlement).map(
      (one) => (one.input.body as Record<string, unknown>).seenBalanceCents,
    );
  /** A job closed since: Dani owes $470.00 now, with one more line. */
  const daniOwesMore = () => {
    api.balances = () => ok({ balances: [balance(DANI, "Dani", -47000), ...WEEK.slice(1)] });
    api.lines = () =>
      ok({
        items: [entry(3, -5350, "job", "Lockout"), entry(1, -30000), entry(2, -11650)],
        nextCursor: null,
      });
  };
  const refuse = () => {
    api.close = () => {
      daniOwesMore();
      return failed("balance_changed", 409);
    };
  };

  it("Given Dani owes $416.50, when Dani paid me $416.50 is pressed, then `closeSettlement` is sent with `seenBalanceCents` -41650", async () => {
    await open();
    await openConfirm("Dani");

    await press(inDialog("Dani paid me $416.50"));

    expect(sentAmounts()).toEqual([-41650]);
  });

  it("Given the open confirm step, when the balances are read again with another amount, then the step keeps the amount it opened with and Confirm sends that one", async () => {
    await open();
    await openConfirm("Dani");
    daniOwesMore();
    await reload();
    const row = cells("Dani")[3];
    const step = dialogWords();

    await press(confirmButton());

    expect(row).toBe("+$470.00");
    expect(step).toContain("Dani owes you $416.50");
    expect(sentAmounts()).toEqual([-41650]);
  });

  it("Given a confirm that failed, when Try again is pressed, then the same Idempotency-Key and the same amount are sent", async () => {
    api.close = () => failed("internal");
    await open();
    await openConfirm("Dani");
    await press(confirmButton());
    daniOwesMore();
    await reload();

    await press(inDialog("Try again"));

    const keys = callsTo(closeSettlement).map((one) => one.input.idempotencyKey);
    expect(keys).toHaveLength(2);
    expect(keys[1]).toBe(keys[0]);
    expect(sentAmounts()).toEqual([-41650, -41650]);
  });

  it('Given 409 `balance_changed`, when the owner confirms, then the step closes, the drawer shows the new balance and lines, and it reads "The balance changed, so this didn\'t go through. Check the amount and try again."', async () => {
    refuse();
    await open();
    await openConfirm("Dani");

    await press(confirmButton());

    expect(dialogWords()).toContain(CHANGED);
    expect(confirmButton()).toBeUndefined();
    expect(inDialog("Try again")).toBeUndefined();
    expect(dialogWords()).toContain("$470.00");
    expect(dialogWords()).toContain("Lockout");
    expect(callsTo(closeSettlement)).toHaveLength(1);
  });

  it("Given a refused settlement, when Settle up is pressed again, then the step has the new amount and Confirm sends it with a new Idempotency-Key", async () => {
    refuse();
    await open();
    await openConfirm("Dani");
    await press(confirmButton());
    api.close = () => ok({ settlement: settlementOf(S1, DANI, -47000, 3) });

    await press(inDialog("Settle up"));
    const step = dialogWords();
    await press(confirmButton());

    expect(step).toContain("Dani owes you $470.00");
    expect(step).not.toContain(CHANGED);
    expect(sentAmounts()).toEqual([-41650, -47000]);
    const keys = callsTo(closeSettlement).map((one) => one.input.idempotencyKey);
    expect(keys[1]).not.toBe(keys[0]);
  });

  it("Given Dani's step was opened again with a new amount while the first still sends, when the first fails, then the step shows the first amount and Try again sends that amount with the first Idempotency-Key", async () => {
    await open();
    const answerDani = await leaveDaniSending();
    daniOwesMore();
    await reload();
    await press(settleButton("Dani"));
    const reopened = dialogWords();

    await answerDani(failed("internal"));
    const failedStep = dialogWords();
    await press(inDialog("Try again"));

    expect(reopened).toContain("Dani owes you $470.00");
    expect(failedStep).toContain("Dani owes you $416.50");
    // Only the live balance over the step.
    expect(failedStep.split("Dani owes you $470.00")).toHaveLength(2);
    expect(sentAmounts()).toEqual([-41650, -41650]);
    const keys = callsTo(closeSettlement).map((one) => one.input.idempotencyKey);
    expect(keys[1]).toBe(keys[0]);
  });

  it("Given Dani's step was closed while it sent, when 409 `balance_changed` arrives, then the page's \"The settle-up didn't go through\" banner names Dani and another tech's open step is not touched", async () => {
    await open();
    const answerDani = await leaveDaniSending();
    await press(settleButton("Mike"));
    daniOwesMore();

    await answerDani(failed("balance_changed", 409));

    expect(
      words(banner("The settle-up didn't go through") ?? document.createElement("div")),
    ).toContain("Dani owes you");
    expect(cells("Dani")[3]).toBe("+$470.00");
    expect(dialogWords()).toContain("Mike owes you $180.00");
    expect(dialogWords()).not.toContain(CHANGED);
  });
});

describe("money page settlement history", () => {
  it("Given balances for Dani and Carlos, when the history loads, then `listSettlements` is asked once per tech with that business and 10 a page", async () => {
    await open();

    const asked = callsTo(listSettlements).map((one) => one.input.query);
    expect(asked).toHaveLength(WEEK.length);
    expect(asked).toContainEqual({ businessId: A, techId: DANI, limit: 10 });
    expect(asked).toContainEqual({ businessId: A, techId: CARLOS, limit: 10 });
  });

  it('Given settlements of two techs, then the band "Past settle-ups" has the 10 newest, newest first, last on the page', async () => {
    auth.businesses = { [A]: ANALYST };
    api.balances = () => ok({ balances: [WEEK[0], WEEK[2]] });
    let n = 0;
    const nextId = () => {
      n += 1;
      return n;
    };
    api.settlements = (query) =>
      ok({
        items: Array.from({ length: 10 }, (_, i) => ({
          ...settlementOf(
            `0193b6a0-7c00-7000-8000-0000000002${nextId().toString().padStart(2, "0")}`,
            query.techId as string,
            -100,
            1,
          ),
          // Dani on even days, Carlos on odd ones, so the newest 10 mix both.
          closedAt: `2026-11-${(10 + 2 * i + (query.techId === DANI ? 1 : 0)).toString()}T18:00:00.000Z`,
        })),
        nextCursor: null,
      });
    await open();

    const rows = settlementRows().map((one) => [...one.querySelectorAll("td")].map(read));
    expect(rows.map((one) => one[0])).toEqual(
      Array.from({ length: 10 }, (_, i) => (i % 2 === 0 ? "Dani" : "Carlos")),
    );
    expect(rows.map((one) => one[1]?.slice(0, 6))).toEqual(
      Array.from({ length: 10 }, (_, i) => `Nov ${29 - i}`),
    );
    expect(isAbove(tableOf("Settle up"), tableOf("Past settle-ups"))).toBe(true);
    expect(isAbove(link("/insights/history?from=money"), tableOf("Past settle-ups"))).toBe(true);
  });

  it('Given Dani\'s settlement of -41650 with 14 entries closed 2026-12-05, then its row reads "Dani", "Dec 5, 2026", "14 lines", "$416.50 received"; one of 6300 reads "$63.00 paid"', async () => {
    await open();

    const dani = [...(settlementRow("Dani")?.querySelectorAll("td") ?? [])].map(texts);
    const carlos = [...(settlementRow("Carlos")?.querySelectorAll("td") ?? [])].map(texts);
    expect(dani).toEqual([["Dani"], ["Dec 5, 2026", "14 lines"], ["$416.50 received"]]);
    expect(carlos[2]).toEqual(["$63.00 paid"]);
  });

  it("Given a click on a row, or Enter on its open button, then that settlement opens read only", async () => {
    await open();
    await press(settlementRow("Dani")?.querySelector("td"));
    const clicked = words(dialog() ?? document.createElement("div"));
    const clickedChanges = buttons(dialog() ?? document.createElement("div"))
      .map(words)
      .filter((one) => /close week|correct|mark as|settle|save|delete/i.test(one));
    await press(inDialog("Close"));
    // Enter on a real <button> is a click; happy-dom does not turn the key into one.
    const byKey = openButton(settlementRow("Carlos"));
    byKey?.focus();
    const focused = document.activeElement === byKey;

    await press(byKey);

    expect(clicked).toContain("$300.00");
    expect(clickedChanges).toEqual([]);
    expect([byKey?.tagName, byKey?.type, focused]).toEqual(["BUTTON", "button", true]);
    expect(callsTo(getSettlement).at(-1)?.input.params).toEqual({ settlementId: S2 });
    expect(inDialog("Settle up")).toBeUndefined();
  });

  it('Given no settlement, or they are loading, then the card says "No settle-ups yet" or "Loading settle-ups…" under its title', async () => {
    api.settlements = () => ok({ items: [], nextCursor: null });
    await open();
    const none = texts(sectionTitled("Past settle-ups"));
    act(() => root.render(null));
    client.clear();
    api.settlements = never;

    await open();

    expect(none).toEqual([
      "Past settle-ups",
      "No settle-ups yet",
      "Each one is saved here with its date and amount.",
    ]);
    expect(texts(sectionTitled("Past settle-ups"))).toEqual([
      "Past settle-ups",
      "Loading settle-ups…",
    ]);
  });

  it("Given one tech's history failed, then the banner with Try again shows, and the rows that were read stay", async () => {
    api.settlements = (query) =>
      query.techId === DANI
        ? failed("internal")
        : ok({
            items: query.techId === CARLOS ? [settlementOf(S2, CARLOS, 6300, 2)] : [],
            nextCursor: null,
          });

    await open();

    const shownBanner = banner("Couldn't load settle-ups");
    expect(button("Try again", shownBanner ?? document.createElement("div"))).toBeDefined();
    expect(settlementRows().map((one) => read(one.querySelector("td")))).toEqual(["Carlos"]);
  });

  it("Given every tech's history failed, then the banner with Try again shows under the title Past settle-ups", async () => {
    api.settlements = () => failed("internal");

    await open();

    const card = sectionTitled("Past settle-ups");
    const shownBanner = banner("Couldn't load settle-ups");
    expect(card?.contains(shownBanner ?? null)).toBe(true);
    expect(button("Try again", card)).toBeDefined();
    expect(shown()).not.toContain("No settle-ups yet");
  });

  it("Given the owner opens a settlement, when the drawer opens, then it asks `getSettlement` with its id and business and shows its lines", async () => {
    await open();

    await press(openButton(settlementRow("Dani")));

    const asked = callsTo(getSettlement)[0]?.input;
    expect(asked?.params).toEqual({ settlementId: S1 });
    expect(asked?.query).toEqual({ businessId: A });
    expect(words(dialog() as HTMLElement)).toContain("$300.00");
  });

  it("Given a settlement drawer, when it shows, then it has no Settle up, no correction and no other button that changes anything (read-only)", async () => {
    await open();
    await press(openButton(settlementRow("Dani")));

    const names = buttons(dialog() as HTMLElement).map(words);

    expect(inDialog("Settle up")).toBeUndefined();
    expect(
      names.filter((one) => /close week|correct|mark as|settle|save|delete/i.test(one)),
    ).toEqual([]);
  });
});

describe("money page opens by URL", () => {
  it("Given `/money?settle=<techId>&business=<id>`, then that tech's confirm step opens on the new page, nothing is sent, and closing it leaves `/money`", async () => {
    const router = await openUrl(`/money?settle=${DANI}&business=${A}`);
    const opened = words(dialog() ?? document.createElement("div"));
    const newPage = settleButton("Dani") !== null;

    await press(inDialog("Close"));

    expect(newPage).toBe(true);
    expect(opened).toContain("Dani owes you $416.50");
    expect(callsTo(closeSettlement)).toEqual([]);
    expect(dialog()).toBeNull();
    expect(router.state.location.href).toBe("/money");
  });

  it("Given `/money?questions=open&business=<id>`, then the questions drawer opens; given another business's id, then neither link opens anything", async () => {
    api.answers.listFixRequests = () => ok({ items: [question()], nextCursor: null });
    await openUrl(`/money?questions=open&business=${A}`);
    const own = words(dialog() ?? document.createElement("div"));
    const newPage = tableOf("Settle up") !== undefined;
    const others: unknown[] = [];

    for (const url of ["/money?questions=open", `/money?settle=${DANI}`]) {
      act(() => root.render(null));
      client.clear();
      await openUrl(`${url}&business=${B}`);
      others.push([tableOf("Settle up") !== undefined, dialog()]);
    }

    expect(own).toContain("Question from Naomi");
    expect(newPage).toBe(true);
    expect(others).toEqual([
      [true, null],
      [true, null],
    ]);
    expect(callsTo(closeSettlement)).toEqual([]);
  });
});

// Spec: agent-os/specs/2026-12-23-2100-empty-states (B559).
describe("money page with no balances", () => {
  it("Given no tech and no settle-up, then both sides say $0, the table keeps its heads with one row that says what goes there, and the history says so", async () => {
    api.balances = () => ok({ balances: [] });
    api.settlements = () => ok({ items: [], nextCursor: null });

    await open();

    const heads = [...document.querySelectorAll("th")].map((th) => th.textContent);
    expect(shown()).toContain("Techs owe you$0");
    expect(shown()).toContain("You owe$0");
    expect(heads.slice(0, 4)).toEqual(["Tech", "Status", "Last settled", "Balance"]);
    expect(shown()).toContain("Each tech's balance shows here");
    expect(shown()).toContain("When a tech closes a job, you see who owes whom.");
    expect(shown()).toContain("No settle-ups yet");
  });
});

describe("money page v4 layout", () => {
  it("Given loading, error, empty, offline, a failed reload, or a time zone not known, then the page shows what it showed before, in the same words", async () => {
    const calendar = api.answers.getCalendar;
    const fresh = async () => {
      act(() => root.render(null));
      client.clear();
      await open();
    };
    api.balances = never;
    await fresh();
    expect(document.querySelector("[data-skeleton]"), "loading").not.toBeNull();
    api.balances = () => failed("internal");
    await fresh();
    expect(shown(), "error").toContain("Money couldn't load");
    api.balances = () => ok({ balances: [] });
    await fresh();
    expect(shown(), "empty").toContain("Each tech's balance shows here");
    api.balances = () => ok({ balances: WEEK });
    api.answers.getCalendar = never;
    await fresh();
    expect(document.querySelector("[data-skeleton]"), "zone loading").not.toBeNull();
    expect(shown(), "zone loading").not.toContain("$596.50");
    api.answers.getCalendar = () => failed("internal");
    await fresh();
    expect(shown(), "zone failed").toContain("Money couldn't load");
    expect(shown(), "zone failed").not.toContain("$596.50");

    api.answers.getCalendar = calendar as NonNullable<typeof calendar>;
    await fresh();
    await goOffline();

    expect(isAbove(banner("You're offline"), strip()), "offline").toBe(true);
    expect(stat("Techs owe you")?.[0]).toBe("$596.50");
    online = true;
    onlineManager.setOnline(true);
    act(() => {
      window.dispatchEvent(new Event("online"));
    });
    api.balances = () => failed("internal");
    await reload();
    expect(isAbove(banner("Couldn't refresh"), strip()), "stale").toBe(true);
    expect(shown()).toContain("You're seeing the balances from before.");
    expect(stat("Techs owe you")?.[0]).toBe("$596.50");
  });

  it('Given 899 px, then each tech is a card with name, balance, status, "Last settled Dec 5, 2026" and the same Settle up button; each settlement a card with "Closed Dec 5, 2026, 14 lines"', async () => {
    stubWindowWidth(899);

    await open();

    const dani = texts(cardOf("Settle up", "Dani"));
    for (const text of ["Dani", "+$416.50", "Owes you", "Last settled Dec 5, 2026", "Settle up"]) {
      expect(dani).toContain(text);
    }
    expect(cardOf("Settle up", "Dani")?.contains(settleButton("Dani"))).toBe(true);
    expect(cardsOf("Settle up")).toHaveLength(4);
    const closed = texts(cardOf("Past settle-ups", "Dani"));
    for (const text of ["Dani", "$416.50 received", "Closed Dec 5, 2026, 14 lines"]) {
      expect(closed).toContain(text);
    }
    expect(document.querySelector("table")).toBeNull();
    await press(settleButton("Dani"));
    expect(words(dialog() ?? document.createElement("div"))).toContain("Dani owes you $416.50");
  });

  it('Given a tech never settled, then the wide row reads "—" and the card has no last settled line', async () => {
    const window899 = stubWindowWidth(1200);
    await open();
    const wide = cells("Mike")[2];

    act(() => window899.resize(899));
    await settle();

    expect(wide).toBe("—");
    const mike = texts(cardOf("Settle up", "Mike"));
    expect(mike).toContain("+$180.00");
    expect(mike.join(" ")).not.toContain("Last settled");
    expect(mike).not.toContain("—");
  });
});

describe("money page states", () => {
  it("Given balances are loading with nothing held, when the page shows, then the loading state shows", async () => {
    api.balances = never;

    await open();

    expect(document.querySelector("[data-skeleton]")).not.toBeNull();
  });

  it("Given no tech with entries, when the page shows, then the way it will look shows and no Settle up", async () => {
    api.balances = () => ok({ balances: [] });

    await open();

    expect(shown()).toContain("Each tech's balance shows here");
    expect(button("Settle up")).toBeUndefined();
  });

  it('Given balances failed to load, when the page shows, then "Money couldn\'t load" shows with Try again, and Try again asks again', async () => {
    api.balances = () => failed("internal");
    await open();
    const before = callsTo(listBalances).length;

    await press(button("Try again"));

    expect(shown()).toContain("Money couldn't load");
    expect(callsTo(listBalances).length).toBeGreaterThan(before);
  });

  it("Given data was held, when the browser is offline or the API answers `service_unavailable`, then the offline banner shows above the held data and Settle up is off", async () => {
    await open();
    await goOffline();
    const whileOffline = isAbove(banner("You're offline"), strip());
    const offDisabled = settleButton("Dani")?.getAttribute("aria-disabled");
    online = true;
    onlineManager.setOnline(true);
    act(() => {
      window.dispatchEvent(new Event("online"));
    });
    api.balances = () => failed("service_unavailable", 503);

    await reload();

    expect(whileOffline).toBe(true);
    expect(offDisabled).toBe("true");
    expect(isAbove(banner("You're offline"), strip())).toBe(true);
    expect(stat("Techs owe you")?.[0]).toBe("$596.50");
    expect(settleButton("Dani")?.getAttribute("aria-disabled")).toBe("true");
  });

  it('Given data was held, when a reload fails with another code while online, then a "Couldn\'t refresh" banner shows above it', async () => {
    await open();
    api.balances = () => failed("internal");

    await reload();

    expect(isAbove(banner("Couldn't refresh"), strip())).toBe(true);
    expect(stat("Techs owe you")?.[0]).toBe("$596.50");
  });
});

describe("money page permissions", () => {
  it("Given a person with `balance.view_all` in two businesses, when the page opens, then every call names the first business by id", async () => {
    await open();
    await openTech("Dani");

    const named = api.calls
      .filter((one) => one.routeId !== "getCalendar")
      .map((one) => one.input.query?.businessId);
    expect(named.length).toBeGreaterThan(0);
    expect(new Set(named)).toEqual(new Set([A]));
  });

  it('Given a person with no business giving `balance.view_all`, when the page shows, then "No access to money" shows and nothing is asked', async () => {
    auth.businesses = { [A]: ["balance.view_own"] };

    await open();

    expect(shown()).toContain("No access to money");
    expect(api.calls).toEqual([]);
  });

  it("Given a person with `balance.view_all` but not `settlement.manage`, when the page shows, then there is no Settle up anywhere", async () => {
    auth.businesses = { [A]: VIEWER };
    await open();

    await openTech("Dani");

    expect(button("Settle up")).toBeUndefined();
    expect(inDialog("Settle up")).toBeUndefined();
    expect(words(dialog() as HTMLElement)).toContain("Dani owes you");
  });

  it("Given business A's money is shown, when the business in view changes to B, then A's balances, lines and history are not kept while B's load", async () => {
    await open();
    await openTech("Dani");
    expect(shown()).toContain("$596.50");

    api.balances = never;
    api.settlements = never;
    api.lines = never;
    auth.businesses = { [B]: OWNER };
    await open();

    expect(callsTo(listBalances).at(-1)?.input.query?.businessId).toBe(B);
    expect(shown()).not.toContain("$596.50");
    expect(shown()).not.toContain("Dani");
    expect(dialog()).toBeNull();
    expect(document.querySelector("[data-skeleton]")).not.toBeNull();
  });

  it("Given the balances answer 403 or 404, when the page shows, then held data no longer shows and the error state shows", async () => {
    for (const code of ["permission_denied", "not_found"]) {
      client.clear();
      api.balances = () => ok({ balances: WEEK });
      await open();
      expect(shown(), code).toContain("$596.50");

      api.balances = () => failed(code, code === "not_found" ? 404 : 403);
      await reload();

      expect(shown(), code).not.toContain("$596.50");
      expect(shown(), code).toContain("Money couldn't load");
    }
  });

  it("Given no `settlement.manage`, then no row has Settle up, and the tech drawer no Settle up", async () => {
    auth.businesses = { [A]: VIEWER };
    await open();

    await openTech("Dani");

    expect(rowNames()).toEqual(["Dani", "Mike", "Carlos", "Sara"]);
    expect(settleButtons()).toEqual([]);
    expect(words(dialog() ?? document.createElement("div"))).toContain("Dani owes you");
    expect(inDialog("Settle up")).toBeUndefined();
  });

  it('Given no business with `balance.view_all`, then "No access to money" shows and nothing is asked', async () => {
    await open();
    // First that the page shows with access, so "nothing is asked" is not true by accident.
    const withAccess = tableOf("Settle up") !== undefined;
    act(() => root.render(null));
    client.clear();
    api.calls.length = 0;
    auth.businesses = { [A]: ["balance.view_own"] };

    await open();

    expect(withAccess).toBe(true);
    expect(shown()).toContain("No access to money");
    expect(api.calls).toEqual([]);
  });

  it("Given two businesses, then every call names the first with `balance.view_all`; when the business changes, then no balance, name or settlement of the first shows and the drawer closes", async () => {
    await open();
    await press(openButton(settlementRow("Dani")));
    const opened = dialog() !== null;
    const named = api.calls
      .filter((one) => one.routeId !== "getCalendar")
      .map((one) => one.input.query?.businessId);
    api.balances = never;
    api.settlements = never;
    auth.businesses = { [B]: OWNER };

    await open();

    expect(opened).toBe(true);
    expect(new Set(named)).toEqual(new Set([A]));
    expect(callsTo(listBalances).at(-1)?.input.query?.businessId).toBe(B);
    expect(dialog()).toBeNull();
    for (const old of ["$596.50", "$416.50", "Dani", "Dec 5, 2026"]) {
      expect(shown()).not.toContain(old);
    }
  });

  it("Given the balances answer 403 or 404, then no held balance, settlement or Look back shows", async () => {
    auth.businesses = { [A]: ANALYST };
    for (const code of ["permission_denied", "not_found"]) {
      act(() => root.render(null));
      client.clear();
      api.balances = () => ok({ balances: WEEK });
      await open();
      expect(stat("Techs owe you")?.[0], code).toBe("$596.50");
      expect(settlementRows().length, code).toBeGreaterThan(0);
      expect(sectionTitled("Look back"), code).toBeDefined();

      api.balances = () => failed(code, code === "not_found" ? 404 : 403);
      await reload();

      expect(shown(), code).toContain("Money couldn't load");
      expect(shown(), code).not.toContain("$596.50");
      expect(shown(), code).not.toContain("$416.50");
      expect(sectionTitled("Look back"), code).toBeUndefined();
      expect(sectionTitled("Past settle-ups"), code).toBeUndefined();
      expect(tableOf("Past settle-ups"), code).toBeUndefined();
    }
  });
});
